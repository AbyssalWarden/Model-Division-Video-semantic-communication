import os
import sys
import threading
import socket
import pickle
import zlib
import base64
import io
import time
import uuid
import mimetypes
from queue import Queue
import torch
import torch.nn.functional as F
import cv2
import numpy as np
from PIL import Image
from torchvision import transforms
from werkzeug.utils import secure_filename

# Import Flask and extensions
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_socketio import SocketIO, emit

# Import configuration and error handling
from config import config
from error_handlers import setup_logging, register_error_handlers, APIError, log_request_info, log_response

# Import your modules
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from modules.latent_transformer import LatentTransformer
from modules.jscc_encoder import JSCCEncoder
from modules.common_feature_extractor import CommonFeatureExtractor
from modules.entropy_model import EntropyModel
from modules.semantic_importance import SemanticImportance
from modules.jscc_decoder import JSCCDecoder
from modules.latent_inversion import LatentInversion
from modules.frame_converter import FrameConverter

# Initialize Flask app
app = Flask(__name__)
app.config.from_object(config)

# Enable CORS
CORS(app, resources={r"/*": {"origins": "*"}})

# Initialize SocketIO
socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode='threading',
    message_queue=config.SOCKETIO_MESSAGE_QUEUE,
    logger=app.config['DEBUG'],
    engineio_logger=app.config['DEBUG']
)

# Setup logging
setup_logging(app)

# Register error handlers
register_error_handlers(app)

# Register request/response logging
app.before_request(log_request_info)
app.after_request(log_response)

# Device configuration
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
app.logger.info(f'Using device: {DEVICE}')

# Image transformation
transform = transforms.Compose([
    transforms.Resize((256, 256)),
    transforms.ToTensor()
])

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIDEO_DIR = os.path.join(PROJECT_ROOT, 'video')
FRAMES_DIR = os.path.join(PROJECT_ROOT, 'frames')
frame_converter = FrameConverter(VIDEO_DIR, FRAMES_DIR, persist_frames=True)
frame_queue: "Queue" = Queue()
video_progress = {}
video_progress_lock = threading.Lock()
frame_worker_thread = None
PORT = config.PORT


def _default_progress_state():
    return {
        'status': 'initialized',
        'frames_total': 0,
        'frames_converted': 0,
        'frames_sent': 0,
        'last_frame_index': -1,
        'error': None
    }


def _progress_snapshot(video_id):
    progress = video_progress.get(video_id)
    if not progress:
        return {'video_id': video_id}
    snapshot = {k: v for k, v in progress.items() if k != 'video_path'}
    snapshot['video_id'] = video_id
    return snapshot


def update_video_progress(video_id, **kwargs):
    if not video_id:
        return None
    with video_progress_lock:
        progress = video_progress.setdefault(video_id, _default_progress_state())
        for key, value in kwargs.items():
            if value is not None:
                progress[key] = value
        progress['last_updated'] = time.time()
        snapshot = _progress_snapshot(video_id)
    socketio.emit('video_progress', snapshot)
    return snapshot


def process_video_to_frames(video_id, video_path):
    update_video_progress(
        video_id,
        status='converting',
        frames_converted=0,
        frames_sent=0,
        frames_total=0,
        error=None,
        video_path=video_path
    )

    def on_frame_enqueued(payload):
        estimate = payload.get('total_estimate') or 0
        with video_progress_lock:
            progress = video_progress.setdefault(video_id, _default_progress_state())
            progress['frames_converted'] = payload.get('frame_index', 0) + 1
            if estimate:
                progress['frames_total'] = max(progress.get('frames_total', 0), estimate)
            progress['status'] = 'converting'
            progress['last_updated'] = time.time()
            snapshot = _progress_snapshot(video_id)
        socketio.emit('video_progress', snapshot)

    try:
        frame_converter.convert_and_queue(
            video_path,
            frame_queue,
            video_id,
            persist_override=None,
            on_frame_enqueued=on_frame_enqueued
        )
        update_video_progress(video_id, status='queued_for_transmission')
    except Exception as exc:
        update_video_progress(video_id, status='error', error=str(exc))


def encode_and_send_image(img: Image.Image):
    global receiver_conn
    if receiver_conn is None:
        raise RuntimeError('Receiver not connected')

    x = transform(img).unsqueeze(0).to(DEVICE)

    with torch.no_grad():
        Lg = latent_tf(x)
        Yg = jscc_enc(Lg)
        Wgc, Wgi = cfe(Yg)
        Wg = Yg
        em = entropy_model(Wg)
        Sg = sem_importance(Wg, em)
        Sg = F.normalize(Sg, p=2, dim=1)
        noise = torch.randn_like(Sg) * 0.1
        Sg_noisy = Sg + noise
        symbols = Sg_noisy.flatten().cpu().numpy()

    payload = zlib.compress(pickle.dumps(symbols))
    receiver_conn.sendall(len(payload).to_bytes(4, 'big'))
    receiver_conn.sendall(payload)
    return len(payload)


def process_frame_payload(payload):
    frame_bytes = payload.get('frame_bytes')
    if frame_bytes is None:
        raise ValueError('Frame payload missing frame bytes')

    img = Image.open(io.BytesIO(frame_bytes)).convert("RGB")
    return encode_and_send_image(img)


def wait_for_receiver_connection(video_id=None):
    while receiver_conn is None:
        if video_id:
            update_video_progress(video_id, status='waiting_receiver')
        time.sleep(1)


def frame_worker():
    while True:
        payload = frame_queue.get()
        video_id = payload.get('video_id')
        try:
            wait_for_receiver_connection(video_id)
            size = process_frame_payload(payload)
            total_estimate = payload.get('total_estimate')
            if video_id:
                with video_progress_lock:
                    progress = video_progress.setdefault(video_id, _default_progress_state())
                    progress['frames_sent'] = progress.get('frames_sent', 0) + 1
                    if total_estimate:
                        progress['frames_total'] = max(progress.get('frames_total', 0), total_estimate)
                    progress['status'] = 'transmitting'
                    progress['last_frame_index'] = payload.get('frame_index', progress.get('last_frame_index', -1))
                    progress['last_frame_size'] = size
                    progress['last_updated'] = time.time()
                    snapshot = _progress_snapshot(video_id)
                socketio.emit('video_progress', snapshot)
                frames_total = snapshot.get('frames_total') or 0
                if frames_total and snapshot.get('frames_sent', 0) >= frames_total:
                    update_video_progress(video_id, status='completed')
        except Exception as exc:
            if video_id:
                update_video_progress(video_id, status='error', error=str(exc))
            else:
                socketio.emit('log', f'Frame worker error: {exc}')
        finally:
            frame_queue.task_done()


def ensure_frame_worker():
    global frame_worker_thread
    if frame_worker_thread is None or not frame_worker_thread.is_alive():
        frame_worker_thread = threading.Thread(target=frame_worker, daemon=True)
        frame_worker_thread.start()


ensure_frame_worker()

# Network IP detection functions from main.py
def get_local_ip():
    """Get the local network IP address (WiFi/Ethernet)"""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0)
        try:
            s.connect(('10.254.254.254', 1))
            ip = s.getsockname()[0]
        except Exception:
            ip = socket.gethostbyname(socket.gethostname())
        finally:
            s.close()
        return ip
    except Exception:
        return "127.0.0.1"

def get_all_network_ips():
    """Get all network interface IP addresses with detailed information"""
    interfaces = []
    try:
        import netifaces
        for interface in netifaces.interfaces():
            addrs = netifaces.ifaddresses(interface)
            if netifaces.AF_INET in addrs:
                for addr in addrs[netifaces.AF_INET]:
                    ip = addr.get('addr')
                    netmask = addr.get('netmask', '')
                    if ip and not ip.startswith('127.'):
                        # Try to detect if this is a WiFi interface
                        is_wifi = False
                        interface_lower = interface.lower()
                        if any(wifi_term in interface_lower for wifi_term in ['wlan', 'wifi', 'wireless', 'wi-fi']):
                            is_wifi = True
                        elif sys.platform == 'win32':
                            # On Windows, try to check if interface is wireless
                            try:
                                import subprocess
                                result = subprocess.run(['netsh', 'interface', 'show', 'interface', f'name="{interface}"'], 
                                                      capture_output=True, text=True, timeout=2)
                                if 'wireless' in result.stdout.lower() or 'wlan' in result.stdout.lower():
                                    is_wifi = True
                            except:
                                pass
                        
                        # Get gateway if available
                        gateway = None
                        try:
                            gateways = netifaces.gateways()
                            if netifaces.AF_INET in gateways:
                                for gw in gateways[netifaces.AF_INET]:
                                    if gw[1] == interface:
                                        gateway = gw[0]
                                        break
                        except:
                            pass
                        
                        interfaces.append({
                            'interface': interface,
                            'ip': ip,
                            'netmask': netmask,
                            'gateway': gateway,
                            'is_wifi': is_wifi,
                            'type': 'WiFi' if is_wifi else 'Ethernet'
                        })
    except ImportError:
        local_ip = get_local_ip()
        if local_ip != "127.0.0.1":
            interfaces.append({
                'interface': 'default',
                'ip': local_ip,
                'netmask': '',
                'gateway': None,
                'is_wifi': False,
                'type': 'Unknown'
            })
    return interfaces

# Determine HOST IP (can be overridden by environment variable)
HOST = os.getenv('MDVSC_HOST', '192.168.1.33')
if HOST is None:
    HOST = get_local_ip()
    if HOST == "127.0.0.1":
        print("Warning: Could not detect network IP, using localhost (127.0.0.1)")
        print("For WiFi transmission, set MDVSC_HOST environment variable")
    else:
        print(f"Auto-detected network IP: {HOST}")
else:
    print(f"Using specified host: {HOST}")

# Initialize models
print("Loading models...")
latent_tf = LatentTransformer().to(DEVICE).eval()
jscc_enc = JSCCEncoder().to(DEVICE).eval()
cfe = CommonFeatureExtractor().to(DEVICE).eval()
entropy_model = EntropyModel().to(DEVICE).eval()
sem_importance = SemanticImportance().to(DEVICE).eval()
jscc_dec = JSCCDecoder().to(DEVICE).eval()
latent_inv = LatentInversion().to(DEVICE).eval()
print("Models loaded!")

# Global connection state
receiver_conn = None
receiver_thread = None
server_socket = None

# Legacy/Unused globals (init to None to prevent NameError)
sender_discovery = None
receiver_discovery_running = None
video_receiver = None
image_receiver = None

def start_receiver_server():
    global receiver_conn, server_socket
    # Use same binding logic as main.py: bind to 0.0.0.0 for WiFi, HOST for localhost
    bind_host = "0.0.0.0" if HOST != "127.0.0.1" else HOST
    server_socket = socket.socket()
    server_socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        server_socket.bind((bind_host, PORT))
        server_socket.listen(1)
        socketio.emit('log', f'Server started on {HOST}:{PORT}. Waiting for receiver...')
        socketio.emit('log', f'Receiver should connect to: {HOST}:{PORT}')
        
        conn, addr = server_socket.accept()
        receiver_conn = conn
        socketio.emit('connection_status', {'connected': True, 'address': str(addr)})
        socketio.emit('log', f'Receiver connected: {addr}')
        
        receive_loop(conn)
    except Exception as e:
        socketio.emit('log', f'Error starting server: {str(e)}')
        socketio.emit('log', f'Make sure port {PORT} is not in use and firewall allows connections')
        if server_socket:
            try:
                server_socket.close()
            except:
                pass
        receiver_conn = None
        socketio.emit('connection_status', {'connected': False})

def receive_loop(conn):
    global receiver_conn
    while True:
        try:
            size_bytes = conn.recv(4)
            if not size_bytes:
                break
            size = int.from_bytes(size_bytes, 'big')
            payload = b""
            while len(payload) < size:
                chunk = conn.recv(4096)
                if not chunk:
                    break
                payload += chunk
            
            symbols = pickle.loads(zlib.decompress(payload))
            Sg_noisy = torch.from_numpy(symbols).float().to(DEVICE).view(1, 256, 16, 16)
            
            with torch.no_grad():
                entropy = entropy_model(Sg_noisy)
                Sg = sem_importance(Sg_noisy, entropy)
                Y_hat = jscc_dec(Sg_noisy, Sg)
                x_hat = latent_inv(Y_hat)
            
            frame = (x_hat[0].cpu().permute(1,2,0).numpy() * 255).astype(np.uint8)
            frame = cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)
            ent_map = entropy[0].mean(0).cpu().numpy()
            ent_map = cv2.resize(ent_map, (256, 256))
            ent_map = cv2.applyColorMap((ent_map * 255 / ent_map.max()).astype(np.uint8), cv2.COLORMAP_JET)
            frame = cv2.addWeighted(frame, 0.7, ent_map, 0.3, 0)
            cv2.putText(frame, "MDVSC - Bao et al. 2025", (10, 40), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 255), 3)
            
            img = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            img_pil = Image.fromarray(img).resize((600, 600))
            
            # Convert to base64
            buffered = io.BytesIO()
            img_pil.save(buffered, format="PNG")
            img_base64 = base64.b64encode(buffered.getvalue()).decode()
            
            socketio.emit('reconstructed', img_base64)
            socketio.emit('log', 'LIVE RECONSTRUCTION SUCCESS!')
            
        except Exception as e:
            socketio.emit('log', f'Error: {str(e)}')
            break
    
    receiver_conn = None
    socketio.emit('connection_status', {'connected': False})

@app.route('/api/send-image', methods=['POST'])
def send_image():
    if 'image' not in request.files:
        return jsonify({'error': 'No image provided'}), 400
    
    try:
        file = request.files['image']
        img = Image.open(file.stream).convert("RGB")
        size = encode_and_send_image(img)
        
        return jsonify({'success': True, 'size': size})
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/upload-video', methods=['POST'])
def upload_video():
    if 'video' not in request.files:
        return jsonify({'error': 'No video provided'}), 400

    file = request.files['video']
    if file.filename == '':
        return jsonify({'error': 'Empty filename'}), 400

    filename = secure_filename(file.filename)
    if not filename:
        filename = 'video.mp4'

    video_id = str(uuid.uuid4())
    _, ext = os.path.splitext(filename)
    stored_name = f"{video_id}{ext or '.mp4'}"
    video_path = os.path.join(VIDEO_DIR, stored_name)

    try:
        file.save(video_path)
        update_video_progress(
            video_id,
            status='uploaded',
            frames_converted=0,
            frames_sent=0,
            frames_total=0,
            error=None,
            video_path=video_path
        )
        ensure_frame_worker()
        threading.Thread(target=process_video_to_frames, args=(video_id, video_path), daemon=True).start()
        socketio.emit('log', f'Video uploaded: {filename} (ID: {video_id})')
        return jsonify({'success': True, 'video_id': video_id})
    except Exception as exc:
        update_video_progress(video_id, status='error', error=str(exc))
        return jsonify({'error': str(exc)}), 500


@app.route('/api/video-progress/<video_id>', methods=['GET'])
def get_video_progress(video_id):
    with video_progress_lock:
        snapshot = _progress_snapshot(video_id)
    if len(snapshot.keys()) == 1:  # only video_id present
        return jsonify({'error': 'Video not found'}), 404
    return jsonify({'progress': snapshot})


@app.route('/api/video-progress', methods=['GET'])
def list_video_progress():
    with video_progress_lock:
        snapshots = [_progress_snapshot(v_id) for v_id in video_progress.keys()]
    return jsonify({'videos': snapshots})

@app.route('/api/list-ips', methods=['GET'])
def list_ips():
    """API endpoint to list all available network IPs with detailed information"""
    interfaces = get_all_network_ips()
    return jsonify({'interfaces': interfaces})

@app.route('/api/scan-networks', methods=['POST'])
def scan_networks():
    """API endpoint to refresh/scan network interfaces"""
    try:
        interfaces = get_all_network_ips()
        # Update HOST if we found a better network interface
        global HOST
        wifi_interfaces = [iface for iface in interfaces if iface.get('is_wifi', False)]
        if wifi_interfaces and HOST == "127.0.0.1":
            HOST = wifi_interfaces[0]['ip']
            print(f"Updated HOST to WiFi interface: {HOST}")
        
        return jsonify({
            'success': True,
            'interfaces': interfaces,
            'current_host': HOST
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/set-host', methods=['POST'])
def set_host():
    """API endpoint to manually set the host IP"""
    global HOST
    data = request.get_json()
    if not data or 'host' not in data:
        return jsonify({'error': 'Host IP required'}), 400
    
    new_host = data['host']
    # Validate IP format
    try:
        socket.inet_aton(new_host)
        HOST = new_host
        print(f"Host manually set to: {HOST}")
        return jsonify({
            'success': True,
            'host': HOST,
            'message': f'Host set to {HOST}'
        })
    except socket.error:
        return jsonify({'error': 'Invalid IP address format'}), 400

@app.route('/api/network-info', methods=['GET'])
def network_info():
    """API endpoint to get current network configuration"""
    return jsonify({
        'host': HOST,
        'port': PORT,
        'device': str(DEVICE),
        'receiver_ip': request.remote_addr or 'unknown'
    })


@app.route('/api/dev-first-video', methods=['GET'])
def dev_first_video():
    """Return the first video file in the video directory for dev-mode previews."""
    try:
        if not os.path.exists(VIDEO_DIR):
            return jsonify({'success': False, 'error': 'Video directory not found'}), 404

        video_candidates = sorted(
            [
                f for f in os.listdir(VIDEO_DIR)
                if f.lower().endswith(('.mp4', '.mov', '.avi', '.mkv'))
            ]
        )

        if not video_candidates:
            return jsonify({'success': False, 'error': 'No video files found'}), 404

        first_video = video_candidates[0]
        video_path = os.path.join(VIDEO_DIR, first_video)
        with open(video_path, 'rb') as vf:
            encoded = base64.b64encode(vf.read()).decode('utf-8')

        mime_type, _ = mimetypes.guess_type(video_path)
        return jsonify({
            'success': True,
            'filename': first_video,
            'data': encoded,
            'mime': mime_type or 'video/mp4'
        })
    except Exception as exc:
        return jsonify({'success': False, 'error': str(exc)}), 500

@socketio.on('connect')
def handle_connect():
    emit('log', 'Connected to server')
    emit('network_info', {
        'host': HOST,
        'port': PORT,
        'receiver_ip': request.remote_addr or 'unknown'
    })

@socketio.on('disconnect')
def handle_disconnect():
    emit('log', 'Disconnected from server')

@socketio.on('start_server')
def handle_start_server():
    global receiver_thread, server_socket
    
    if receiver_thread is None or not receiver_thread.is_alive():
        if server_socket:
            try:
                server_socket.close()
            except:
                pass
        
        receiver_thread = threading.Thread(target=start_receiver_server, daemon=True)
        receiver_thread.start()
        socketio.emit('log', 'Starting receiver server...')

# --- Wi-Fi Discovery Integration ---
# --- Wi-Fi Discovery Integration ---
from tran import VideoReceiver, VideoSender, ImageReceiver, RECEIVED_DIR

# Video Transmission Instances
video_receiver = None
image_receiver = None

def socket_log(message):
    socketio.emit('log', message)
    # Simple heuristic to extract status updates for the UI
    if 'Advertising on' in message:
        socketio.emit('discovery_status', {'status': 'advertising'})
    elif 'Connected to sender' in message:
         socketio.emit('discovery_status', {'status': 'connected'})
    elif 'Receiving file' in message:
        # message format: [Video Receiver] Receiving file: filename (size bytes)
        try:
            parts = message.split(': ')
            if len(parts) > 1:
                filename = parts[1].split(' (')[0]
                socketio.emit('transmission_progress', {'status': 'receiving', 'filename': filename})
        except:
            pass
    elif 'Saved:' in message:
        # message format: [Video Receiver] Saved: path
        try:
            path = message.split(': ')[1]
            filename = os.path.basename(path)
            socketio.emit('transmission_progress', {'status': 'complete', 'filename': filename})
            socketio.emit('transfer_complete', {'filename': filename, 'role': 'receiver'})
        except:
            pass

@app.route('/api/network', methods=['GET'])
def get_network_info():
    return jsonify({
        'host': HOST,
        'port': PORT,
        'device': str(DEVICE)
    })

@app.route('/api/scan', methods=['POST'])
def scan_network():
    interfaces = get_all_network_ips()
    return jsonify({
        'success': True,
        'interfaces': interfaces,
        'current_host': HOST
    })

@app.route('/api/set-host', methods=['POST'])
def set_host_ip():
    global HOST
    data = request.json
    if data and 'host' in data:
        HOST = data['host']
        return jsonify({'success': True, 'host': HOST})
    return jsonify({'success': False, 'error': 'Invalid host'}), 400

@app.route('/api/received/<filename>')
def serve_received_video(filename):
    from flask import send_from_directory
    return send_from_directory(RECEIVED_DIR, filename)

@socketio.on('start_broadcast')
def handle_start_broadcast():
    # Deprecated/Unused in new flow, but keeping for safety.
    socketio.emit('log', 'Broadcasting (Legacy Signal)...')

@socketio.on('start_receiver_mode')
def handle_start_receiver_mode():
    """Start the Video Receiver service"""
    global video_receiver, image_receiver
    
    if video_receiver:
        video_receiver.stop()
    if image_receiver:
        image_receiver.stop()
    
    # Pass socket_log as the callback so tran.py logs go to frontend
    video_receiver = VideoReceiver(log_callback=socket_log)
    video_receiver.start()
    
    image_receiver = ImageReceiver(log_callback=socket_log)
    image_receiver.start()
    
    socketio.emit('log', 'Receiver Mode Activated (Unified Protocol: Video + Image)')

@socketio.on('start_sender_mode')
def handle_start_sender_mode(data):
    """Start the Video Sender sequence"""
    print("DEBUG: start_sender_mode event received in app.py") # Debug print
    video_id = data.get('video_id')
    target_path = None
    
    if video_id:
        for fname in os.listdir(VIDEO_DIR):
            if fname.startswith(video_id):
                target_path = os.path.join(VIDEO_DIR, fname)
                break
    
    if not target_path:
        # Fallback: Pick most recent video
        try:
            files = [os.path.join(VIDEO_DIR, f) for f in os.listdir(VIDEO_DIR) if f.endswith(('.mp4', '.avi', '.mov'))]
            if files:
                target_path = max(files, key=os.path.getctime)
        except:
            pass

    if target_path:
        socketio.emit('log', f'Initiating transmission for: {os.path.basename(target_path)}')
        socketio.emit('discovery_status', {'status': 'scanning'})
        
        def sender_log_wrapper(msg):
            socketio.emit('log', msg)
            if 'Sending video file' in msg:
                 socketio.emit('discovery_status', {'status': 'found', 'receiver_ip': 'TARGET'}) # tran.py doesn't give IP easily in log, generic is fine
                 socketio.emit('transmission_progress', {'status': 'sending'})
            if 'sent successfully' in msg:
                 socketio.emit('transmission_progress', {'status': 'complete'})
                 socketio.emit('transfer_complete', {'filename': os.path.basename(target_path), 'role': 'sender'})

        # Run in thread so it doesn't block
        sender = VideoSender(log_callback=sender_log_wrapper)
        sender.send_video_file(target_path)
    else:
        socketio.emit('log', 'Error: No video file found to transmit.')

@socketio.on('stop_discovery')
def handle_stop_discovery():
    """Stop all discovery activities"""
    global sender_discovery, receiver_discovery_running, video_receiver, image_receiver
    
    # Stop Unified Receivers
    if video_receiver:
        video_receiver.stop()
        video_receiver = None
        socketio.emit('log', 'Video Receiver stopped')
    
    if image_receiver:
        image_receiver.stop()
        image_receiver = None
        socketio.emit('log', 'Image Receiver stopped')

    # Legacy cleanup (keeping just in case)
    if sender_discovery:
        sender_discovery.stop_broadcast()
        sender_discovery = None
        socketio.emit('log', 'Stopped broadcasting')

    if receiver_discovery_running:
        receiver_discovery_running['value'] = False
        receiver_discovery_running = None
        socketio.emit('log', 'Stopped scanning')

def create_app():
    """Application factory function."""
    return app

if __name__ == '__main__':
    try:
        app.logger.info(f'Starting {config.APP_NAME} on {config.HOST}:{config.PORT}')
        app.logger.info(f'Environment: {os.getenv("FLASK_ENV", "development")}')
        app.logger.info(f'Debug mode: {config.DEBUG}')
        
        socketio.run(
            app,
            host=config.HOST,
            port=config.PORT,
            debug=config.DEBUG,
            use_reloader=config.DEBUG
        )
    except Exception as e:
        app.logger.error(f'Failed to start application: {str(e)}')
        raise

