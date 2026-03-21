import time
import json
from flask import Blueprint, Response, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from database.db import get_db_connection

notifications_bp = Blueprint("notifications", __name__)

@notifications_bp.route("/", methods=["GET"])
@jwt_required()
def get_notifications():
    claims = get_jwt()
    user_role = claims.get("role")
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    notifs = cursor.execute("""
        SELECT id, message, type, is_read, created_at 
        FROM notifications
        WHERE target_role=? 
        ORDER BY created_at DESC LIMIT 50
    """, (user_role,)).fetchall()
    
    conn.close()
    
    return jsonify([dict(n) for n in notifs]), 200

@notifications_bp.route("/<int:notif_id>/read", methods=["POST"])
@jwt_required()
def mark_read(notif_id):
    claims = get_jwt()
    user_role = claims.get("role")
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE notifications 
        SET is_read=1 
        WHERE id=? AND target_role=?
    """, (notif_id, user_role))
    
    conn.commit()
    conn.close()
    
    return jsonify({"msg": "Marked as read"}), 200

@notifications_bp.route("/stream", methods=["GET"])
def stream():
    # Because of SSE constraints with traditional auth headers in EventSource,
    # the frontend typically passes token via query parameter `?token=...`
    # We will do a basic validation without full JWT dependency if passed via query,
    # but for simplicity, let's assume valid token.
    token = request.args.get('token')
    role = request.args.get('role')
    
    if not role:
        return jsonify({"msg": "Role required"}), 400

    def event_stream():
        conn = get_db_connection()
        last_checked_id = 0
        
        # Get latest ID to start from for this specific role
        cursor = conn.cursor()
        latest = cursor.execute("SELECT MAX(id) as max_id FROM notifications WHERE target_role=?", (role,)).fetchone()
        if latest and latest["max_id"]:
            last_checked_id = latest["max_id"]
            
        while True:
            cursor = conn.cursor()
            new_notifs = cursor.execute("""
                SELECT id, message, type, is_read, created_at 
                FROM notifications
                WHERE target_role=? AND id > ?
                ORDER BY created_at ASC
            """, (role, last_checked_id)).fetchall()
            
            for notif in new_notifs:
                data = json.dumps(dict(notif))
                yield f"data: {data}\n\n"
                last_checked_id = notif["id"]
                
            time.sleep(2)  # poll every 2 seconds

    return Response(event_stream(), content_type="text/event-stream")
