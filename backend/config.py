import os

class Config:
    DEBUG = True
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev_key_very_secret'
    SOCKETIO_MESSAGE_QUEUE = None  # Use in-memory queue
    PORT = 5000
    APP_NAME = "MDVSC"
    HOST = "0.0.0.0"

config = Config()
