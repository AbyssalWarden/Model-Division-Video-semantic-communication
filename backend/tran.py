#!/usr/bin/env python3
"""
Unified Video Transmission + Live Image Sender with Zeroconf Discovery

Features:
- Send video files (reliable transfer with filename/size/progress via Socket.IO logging)
- Send single camera frames on demand ('s' key)
- Automatic receiver discovery (no IP needed)
- Run as receiver or sender

Usage:
    python this_script.py receiver   # On receiving device (handles both files and images)
    python this_script.py sender     # On sending device (can send files OR live images)

Dependencies:
    pip install opencv-python zeroconf flask-socketio
"""

import sys
import socket
import struct
import os
import threading
import time
import cv2
import pickle
from zeroconf import Zeroconf, ServiceInfo, ServiceBrowser, ServiceListener

# -------------------------- Configuration --------------------------

VIDEO_PORT = 5002
VIDEO_SERVICE_TYPE = "_videotrans._tcp.local."
VIDEO_SERVICE_NAME = "VideoReceiver._videotrans._tcp.local."

IMAGE_PORT = 5001
IMAGE_SERVICE_TYPE = "_imgsend._tcp.local."
IMAGE_SERVICE_NAME = "ImageReceiver._imgsend._tcp.local."

BUFFER_SIZE = 4096
RECEIVED_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'received_videos')

if not os.path.exists(RECEIVED_DIR):
    os.makedirs(RECEIVED_DIR)

# -------------------------- Video File Transfer Classes --------------------------

class VideoReceiver:
    def __init__(self, log_callback=None):
        self.log = log_callback or print
        self.running = False
        self.zeroconf = None
        self.server_socket = None

    def start(self):
        if self.running:
            return
        self.running = True
        threading.Thread(target=self._run_video_receiver, daemon=True).start()

    def stop(self):
        self.running = False
        if self.zeroconf:
            try:
                self.zeroconf.unregister_service(self.info)
                self.zeroconf.close()
            except:
                pass
        if self.server_socket:
            try:
                self.server_socket.close()
            except:
                pass

    def _run_video_receiver(self):
        while self.running:
            try:
                # Initialization Loop
                if not self.zeroconf:
                    self.zeroconf = Zeroconf()
                    local_ip = socket.gethostbyname(socket.gethostname())
                    self.info = ServiceInfo(
                        VIDEO_SERVICE_TYPE,
                        VIDEO_SERVICE_NAME,
                        addresses=[socket.inet_aton(local_ip)],
                        port=VIDEO_PORT,
                        properties={"type": "video"},
                    )
                    self.zeroconf.register_service(self.info)
                    self.log(f'[Video Receiver] Advertising on {local_ip}:{VIDEO_PORT}')
                
                if not self.server_socket:
                    self.server_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                    self.server_socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                    self.server_socket.bind(('0.0.0.0', VIDEO_PORT))
                    self.server_socket.listen(5)
                    self.log('[Video Receiver] Waiting for video file connections...')

                # Connection Loop
                while self.running:
                    try:
                        self.server_socket.settimeout(1.0)
                        conn, addr = self.server_socket.accept()
                        self.log(f'[Video Receiver] Connected to sender: {addr}') 
                        threading.Thread(target=self._handle_video_client, args=(conn,), daemon=True).start()
                    except socket.timeout:
                        continue
                    except Exception as e:
                        if self.running: # Only log if we didn't intend to close it
                            self.log(f'[Video Receiver] Server Loop Error: {e}')
                            self._cleanup()
                        break

            except Exception as e:
                self.log(f'[Video Receiver] Initialization Error: {e}. Retrying in 5s...')
                time.sleep(5)
                # Cleanup partial init before retry
                self._cleanup()
        
        self._cleanup() # Final cleanup when running becomes False

    def _cleanup(self):
        if self.zeroconf:
            try:
                self.zeroconf.unregister_service(self.info)
                self.zeroconf.close()
            except: pass
            self.zeroconf = None
        if self.server_socket:
            try: self.server_socket.close()
            except: pass
            self.server_socket = None

    def _handle_video_client(self, conn):
        try:
            raw_len = conn.recv(4)
            if len(raw_len) < 4:
                return
            fname_len = struct.unpack('>I', raw_len)[0]
            filename = conn.recv(fname_len).decode('utf-8')
            raw_size = conn.recv(8)
            file_size = struct.unpack('>Q', raw_size)[0]

            save_path = os.path.join(RECEIVED_DIR, os.path.basename(filename))
            self.log(f'[Video Receiver] Receiving file: {filename} ({file_size} bytes)')

            received = 0
            with open(save_path, 'wb') as f:
                while received < file_size:
                    chunk = conn.recv(min(BUFFER_SIZE, file_size - received))
                    if not chunk:
                        break
                    f.write(chunk)
                    received += len(chunk)

            self.log(f'[Video Receiver] Saved: {save_path}')
            conn.sendall(b'ACK')
        except Exception as e:
            self.log(f'[Video Receiver] Transfer error: {e}')
        finally:
            conn.close()


class VideoSender:
    def __init__(self, log_callback=None):
        self.log = log_callback or print

    def send_video_file(self, filepath):
        print(f"DEBUG: VideoSender.send_video_file called with {filepath}") # Debug print
        self.log(f"DEBUG: VideoSender started for {filepath}")
        threading.Thread(target=self._send_video_file_thread, args=(filepath,), daemon=True).start()

    def _send_video_file_thread(self, filepath):
        if not os.path.exists(filepath):
            self.log(f"[Sender] File not found: {filepath}")
            return

        filename = os.path.basename(filepath)
        file_size = os.path.getsize(filepath)

        self.log(f"[Sender] Scanning for receiver... (Waiting indefinitely)")
        receiver = None
        while not receiver:
            receiver = self._discover_service(VIDEO_SERVICE_TYPE, timeout=5) # Short timeout for loop check
            if not receiver:
                # self.log("[Sender] Still scanning...") # Optional: log to show it's alive, but might spam
                pass 
        
        ip, port = receiver
        self.log(f"[Sender] Sending video file to {ip}:{port}")

        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.connect((ip, port))

            sock.sendall(struct.pack('>I', len(filename.encode())))
            sock.sendall(filename.encode())
            sock.sendall(struct.pack('>Q', file_size))

            with open(filepath, 'rb') as f:
                while True:
                    chunk = f.read(BUFFER_SIZE)
                    if not chunk:
                        break
                    sock.sendall(chunk)

            ack = sock.recv(3)
            self.log("[Sender] Video file sent successfully!" + (" (ACK received)" if ack == b'ACK' else ""))
        except Exception as e:
            self.log(f"[Sender] Failed to send video: {e}")
        finally:
            sock.close()

    def _discover_service(self, service_type, timeout=100000000):
        discovered = []
        event = threading.Event()

        class Listener(ServiceListener):
            def add_service(self, zc, type, name):
                info = zc.get_service_info(type, name)
                if info and info.addresses:
                    ip = socket.inet_ntoa(info.addresses[0])
                    discovered.append((ip, info.port))
                    event.set()

        zc = Zeroconf()
        ServiceBrowser(zc, service_type, Listener())
        event.wait(timeout=timeout)
        zc.close()
        return discovered[0] if discovered else None


# -------------------------- Image Sender/Receiver Functions --------------------------

class ImageReceiver:
    def __init__(self, log_callback=None):
        self.log = log_callback or print
        self.running = False
        self.zeroconf = None
        self.server_socket = None

    def start(self):
        if self.running:
            return
        self.running = True
        threading.Thread(target=self._run_image_receiver, daemon=True).start()

    def stop(self):
        self.running = False
        if self.zeroconf:
            try:
                self.zeroconf.unregister_service(self.info)
                self.zeroconf.close()
            except:
                pass
            self.zeroconf = None
        if self.server_socket:
            try:
                self.server_socket.close()
            except:
                pass
            self.server_socket = None

    def _run_image_receiver(self):
        self.zeroconf = Zeroconf()
        local_ip = socket.gethostbyname(socket.gethostname())
        self.info = ServiceInfo(
            IMAGE_SERVICE_TYPE,
            IMAGE_SERVICE_NAME,
            addresses=[socket.inet_aton(local_ip)],
            port=IMAGE_PORT,
            properties={"type": "image"},
        )
        self.zeroconf.register_service(self.info)
        self.log(f"[Image Receiver] Advertising on {local_ip}:{IMAGE_PORT}")

        self.server_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.server_socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.server_socket.bind(('', IMAGE_PORT))
        self.server_socket.listen(5)

        while self.running:
            try:
                self.server_socket.settimeout(1.0)
                conn, addr = self.server_socket.accept()
                self.log(f"[Image Receiver] Connection from {addr}")
                threading.Thread(target=self._handle_image_connection, args=(conn,), daemon=True).start()
            except socket.timeout:
                continue
            except Exception as e:
                if self.running:
                    self.log(f"[Image Receiver] Error: {e}")
                break
        
        # Cleanup happens in stop(), but just in case loop exits otherwise
        if self.zeroconf:
            try: self.zeroconf.unregister_service(self.info); self.zeroconf.close()
            except: pass

    def _handle_image_connection(self, conn):
        try:
            data = b""
            payload_size = struct.calcsize("Q")
            while len(data) < payload_size:
                packet = conn.recv(4096)
                if not packet:
                    return
                data += packet
            msg_size = struct.unpack("Q", data[:payload_size])[0]
            data = data[payload_size:]

            while len(data) < msg_size:
                packet = conn.recv(4096)
                if not packet:
                    break
                data += packet

            frame = pickle.loads(data[:msg_size])
            # Logic to show image or callback
            # For now, we keep the original behavior of showing using cv2 if possible, 
            # OR better: pass it to a callback if one was provided for frame handling?
            # The original showed it in a cv2 window `cv2.imshow`. 
            # In a backend context, `cv2.imshow` might fail if headless.
            # But the user specifically asked for "Import ... so we dont have to run tran.py separately".
            # If they expect a window to pop up on the SERVER side, we can keep it.
            try:
                cv2.imshow("Received Live Image", frame)
                cv2.waitKey(1)
            except:
                pass # Headless or error
        except Exception as e:
            self.log(f"[Image Receiver] Error: {e}")
        finally:
            conn.close()

# Keep a compatibility function if needed, or remove it.
# def start_image_receiver... removed


def send_live_image():
    receiver = VideoSender()._discover_service(IMAGE_SERVICE_TYPE, timeout=100000000)
    if not receiver:
        print("No image receiver found on network.")
        return None

    ip, port = receiver
    print(f"Connected to image receiver at {ip}:{port}")

    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("Cannot access camera.")
        return

    print("\nLive preview active.")
    print("Press 's' to send current frame")
    print("Press 'q' to quit")

    while True:
        ret, frame = cap.read()
        if not ret:
            continue
        cv2.imshow("Sender Preview - Press 's' to send", frame)
        key = cv2.waitKey(1) & 0xFF
        if key == ord('q'):
            break
        if key == ord('s'):
            try:
                data = pickle.dumps(frame)
                message = struct.pack("Q", len(data)) + data
                sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                sock.connect((ip, port))
                sock.sendall(message)
                sock.close()
                print("Image sent!")
            except Exception as e:
                print(f"Send failed: {e}")

    cap.release()
    cv2.destroyAllWindows()


# -------------------------- Main Modes --------------------------

def receiver_mode():
    print("Starting unified receiver (handles both video files and live images)...")
    video_receiver = VideoReceiver(log_callback=print)
    video_receiver.start()
    
    image_receiver = ImageReceiver(log_callback=print)
    image_receiver.start()
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nShutting down receiver...")
        video_receiver.stop()
        image_receiver.stop()

def sender_mode():
    print("Sender Mode - Choose action:")
    print("1. Send a video file")
    print("2. Send live camera images")
    choice = input("Enter 1 or 2: ").strip()

    if choice == "1":
        filepath = input("Enter full path to video file: ").strip().strip('"\'')
        VideoSender(log_callback=print).send_video_file(filepath)
    elif choice == "2":
        send_live_image()
    else:
        print("Invalid choice.")

if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ["sender", "receiver"]:
        print("Usage: python combined_transmission.py [sender|receiver]")
        sys.exit(1)

    mode = sys.argv[1].lower()
    if mode == "receiver":
        receiver_mode()
    else:
        sender_mode()