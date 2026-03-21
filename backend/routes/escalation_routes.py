from flask import Blueprint, request, jsonify, send_from_directory
from flask_jwt_extended import jwt_required, get_jwt
from database.db import get_db_connection
import os
from werkzeug.utils import secure_filename
import tempfile
import uuid

UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'uploads', 'escalations')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

escalation_bp = Blueprint("escalations", __name__)

@escalation_bp.route("/upload", methods=["POST"])
@jwt_required()
def upload_file():
    if 'file' not in request.files:
        return jsonify({"msg": "No file provided"}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({"msg": "No selected file"}), 400
        
    filename = secure_filename(file.filename)
    unique_filename = f"{uuid.uuid4().hex}_{filename}"
    file_path = os.path.join(UPLOAD_FOLDER, unique_filename)
    file.save(file_path)
    
    file_url = f"http://localhost:5000/api/escalations/uploads/{unique_filename}"
    return jsonify({"file_url": file_url, "file_name": filename}), 200

@escalation_bp.route("/uploads/<filename>")
def serve_file(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)

@escalation_bp.route("", methods=["GET"])
@jwt_required()
def get_escalations():
    claims = get_jwt()
    user_role = claims.get("role")
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    if user_role == "SuperAdmin":
        esc = cursor.execute("SELECT * FROM escalations ORDER BY created_at DESC").fetchall()
    else:
        esc = cursor.execute("SELECT * FROM escalations WHERE target_domain=? OR user_role=? ORDER BY created_at DESC", (user_role, user_role)).fetchall()
        
    conn.close()
    
    return jsonify([dict(e) for e in esc]), 200

@escalation_bp.route("/respond", methods=["POST"])
@jwt_required()
def respond_escalation():
    data = request.json
    esc_id = data.get("escalation_id")
    response_text = data.get("response_text")
    file_url = data.get("file_url")
    file_name = data.get("file_name")
    resolve = data.get("resolve", False)
    
    claims = get_jwt()
    user_role = claims.get("role")
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    esc = cursor.execute("SELECT * FROM escalations WHERE id=?", (esc_id,)).fetchone()
    if not esc:
        conn.close()
        return jsonify({"msg": "Escalation not found"}), 404
        
    if user_role != "SuperAdmin" and esc["target_domain"] != user_role and esc["user_role"] != user_role:
        conn.close()
        return jsonify({"msg": "Unauthorized"}), 403
        
    import json
    from datetime import datetime
    
    chat_history = []
    if esc["response_text"]:
        try:
            chat_history = json.loads(esc["response_text"])
        except:
            chat_history = [{"sender": esc["target_domain"], "text": esc["response_text"]}]
            
    if response_text or file_url:
        chat_history.append({
            "sender": user_role,
            "text": response_text or "",
            "file_url": file_url,
            "file_name": file_name,
            "timestamp": datetime.utcnow().isoformat()
        })
    
    new_response_text = json.dumps(chat_history)
    new_status = 'RESOLVED' if resolve else esc["status"]
        
    cursor.execute("""
        UPDATE escalations 
        SET response_text=?, status=? 
        WHERE id=?
    """, (new_response_text, new_status, esc_id))
    
    # Notify the other party
    if response_text or file_url:
        target_notify_role = esc["user_role"] if user_role == esc["target_domain"] or user_role == "SuperAdmin" else esc["target_domain"]
        notify_type = 'ESCALATION_RESOLVED' if resolve else 'ESCALATION_REPLY'
        msg = f"Ticket #{esc_id} resolved by {user_role}." if resolve else f"New reply on ticket #{esc_id} from {user_role}."
        
        cursor.execute("""
            INSERT INTO notifications (target_role, message, type)
            VALUES (?, ?, ?)
        """, (target_notify_role, msg, notify_type))
    
    conn.commit()
    conn.close()
    
    return jsonify({"msg": "Response submitted"}), 200
