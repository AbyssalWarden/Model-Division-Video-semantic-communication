import os
import time
import threading
import sys
from tran import VideoReceiver, VideoSender, VIDEO_PORT, RECEIVED_DIR

# Ensure received directory verifies
if not os.path.exists(RECEIVED_DIR):
    os.makedirs(RECEIVED_DIR)

def receiver_log(msg):
    print(f"\033[92m[Receiver]\033[0m {msg}")

def sender_log(msg):
    print(f"\033[94m[Sender]\033[0m {msg}")

def create_dummy_video(filename="test_video.mp4"):
    with open(filename, "wb") as f:
        f.write(os.urandom(1024 * 1024)) # 1MB dummy file
    return filename

def test_transmission():
    print(f"Testing transmission logic...")
    
    # 1. Start Receiver
    print("Starting Receiver...")
    receiver = VideoReceiver(log_callback=receiver_log)
    receiver.start()
    
    # Give it a moment to advertise
    time.sleep(2)
    
    # 2. Create Dummy File
    video_file = create_dummy_video()
    print(f"Created dummy video: {video_file}")
    
    # 3. Start Sender
    print("Starting Sender...")
    sender = VideoSender(log_callback=sender_log_wrapper)
    
    # We need a wrapper because VideoSender.log_callback expects 1 arg, 
    # but my sender_log also takes 1 arg.
    # Actually, let's just use the sender_log directly.
    sender.log = sender_log 
    
    # We need to call send_video_file, which starts a thread.
    # To wait for completion, we might need to modify VideoSender or just wait here.
    sender.send_video_file(video_file)
    
    # 4. Wait/Monitor
    print("Monitoring transfer...")
    start_time = time.time()
    success = False
    
    while time.time() - start_time < 30: # 30s timeout
        # Check if file exists in received_videos
        expected_path = os.path.join(RECEIVED_DIR, video_file)
        if os.path.exists(expected_path):
            size = os.path.getsize(expected_path)
            if size == 1024 * 1024:
                print(f"\033[92mSUCCESS! File received and verified size: {size} bytes\033[0m")
                success = True
                break
        time.sleep(1)
        
    if not success:
        print("\033[91mFAILURE: Timed out waiting for file transfer.\033[0m")
    
    # Cleanup
    print("Cleaning up...")
    receiver.stop()
    if os.path.exists(video_file):
        os.remove(video_file)
    if os.path.exists(os.path.join(RECEIVED_DIR, video_file)):
        os.remove(os.path.join(RECEIVED_DIR, video_file))
        
    print("Test Complete.")

def sender_log_wrapper(msg):
    sender_log(msg)

if __name__ == "__main__":
    try:
        test_transmission()
    except KeyboardInterrupt:
        print("Interrupted")
