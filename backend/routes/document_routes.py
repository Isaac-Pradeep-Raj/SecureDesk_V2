import os
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from werkzeug.utils import secure_filename
from services.document_processor import process_document

from database.db import get_db_connection

doc_bp = Blueprint("documents", __name__)

UPLOAD_FOLDER = "uploads"
ALLOWED_DOMAINS = {"HR", "DEV", "IT", "Security"}
ALLOWED_CLASSIFICATIONS = {"PUBLIC", "INTERNAL", "RESTRICTED", "CONFIDENTIAL"}


@doc_bp.route("/upload", methods=["POST"])
@jwt_required()
def upload_document():
    claims = get_jwt()
    role = claims.get("role")

    if role != "SuperAdmin":
        return jsonify({"msg": "Only admin can upload documents"}), 403

    if "file" not in request.files:
        return jsonify({"msg": "No file provided"}), 400

    file = request.files["file"]
    domain = request.form.get("domain")
    classification = request.form.get("classification")

    if file.filename == "":
        return jsonify({"msg": "Empty filename"}), 400

    if domain not in ALLOWED_DOMAINS:
        return jsonify({"msg": "Invalid domain"}), 400

    if classification not in ALLOWED_CLASSIFICATIONS:
        return jsonify({"msg": "Invalid classification"}), 400

    filename = secure_filename(file.filename)
    if not filename:
        return jsonify({"msg": "Invalid filename"}), 400

    os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    filepath = os.path.join(UPLOAD_FOLDER, filename)
    file.save(filepath)

    retention_mode = request.form.get("retention_mode", "Permanent")
    expiry_date = request.form.get("expiry_date")

    user = get_jwt_identity()

    conn = get_db_connection()

    cursor = conn.cursor()

    if retention_mode == "Temporary" and expiry_date:
        cursor.execute(
            """
            INSERT INTO documents (filename, domain, classification, uploaded_by, expires_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (filename, domain, classification, user, expiry_date),
        )
    else:
        cursor.execute(
            """
            INSERT INTO documents (filename, domain, classification, uploaded_by)
            VALUES (?, ?, ?, ?)
            """,
            (filename, domain, classification, user),
        )

    document_id = cursor.lastrowid

    conn.commit()
    conn.close()

    # Start processing
    process_document(document_id, filename)

    return jsonify({"msg": "File uploaded successfully"})

@doc_bp.route("/all", methods=["GET"])
@jwt_required()
def get_all_documents():
    claims = get_jwt()
    if claims.get("role") != "SuperAdmin":
        return jsonify({"msg": "Only admin can view all docs"}), 403

    conn = get_db_connection()
    cursor = conn.cursor()
    docs = cursor.execute("SELECT * FROM documents ORDER BY created_at DESC").fetchall()
    conn.close()
    return jsonify([dict(d) for d in docs]), 200

@doc_bp.route("/update", methods=["POST"])
@jwt_required()
def update_document_status():
    claims = get_jwt()
    if claims.get("role") != "SuperAdmin":
        return jsonify({"msg": "Unauthorized"}), 403

    data = request.json
    doc_id = data.get("document_id")
    new_status = data.get("status")

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE documents SET status=? WHERE id=?", (new_status, doc_id))
    conn.commit()
    conn.close()
    
    # Rebuild index since disabled documents shouldn't be searched
    from services.vector_service import clear_index
    from services.vector_loader import load_chunks_into_vector_db
    clear_index()
    load_chunks_into_vector_db()

    return jsonify({"msg": f"Document status updated to {new_status}"}), 200

@doc_bp.route("/<int:doc_id>", methods=["DELETE"])
@jwt_required()
def delete_document(doc_id):
    claims = get_jwt()
    if claims.get("role") != "SuperAdmin":
        return jsonify({"msg": "Unauthorized"}), 403

    conn = get_db_connection()
    cursor = conn.cursor()
    
    doc = cursor.execute("SELECT filename FROM documents WHERE id=?", (doc_id,)).fetchone()
    if not doc:
        conn.close()
        return jsonify({"msg": "Not found"}), 404
        
    cursor.execute("DELETE FROM document_chunks WHERE document_id=?", (doc_id,))
    cursor.execute("DELETE FROM documents WHERE id=?", (doc_id,))
    conn.commit()
    conn.close()
    
    import os
    from services.document_processor import UPLOAD_FOLDER
    filepath = os.path.join(UPLOAD_FOLDER, doc["filename"])
    if os.path.exists(filepath):
        try: os.remove(filepath)
        except: pass
        
    from services.vector_service import clear_index
    from services.vector_loader import load_chunks_into_vector_db
    clear_index()
    load_chunks_into_vector_db()
        
    return jsonify({"msg": "Document deleted"}), 200

@doc_bp.route("/reindex/<int:doc_id>", methods=["POST"])
@jwt_required()
def reindex_document(doc_id):
    claims = get_jwt()
    if claims.get("role") != "SuperAdmin":
        return jsonify({"msg": "Unauthorized"}), 403
        
    conn = get_db_connection()
    cursor = conn.cursor()
    doc = cursor.execute("SELECT filename FROM documents WHERE id=?", (doc_id,)).fetchone()
    if not doc:
        conn.close()
        return jsonify({"msg": "Not found"}), 404
        
    cursor.execute("DELETE FROM document_chunks WHERE document_id=?", (doc_id,))
    conn.commit()
    conn.close()
    
    from services.vector_service import clear_index
    from services.vector_loader import load_chunks_into_vector_db
    from services.document_processor import process_document
    
    process_document(doc_id, doc["filename"])
    clear_index()
    load_chunks_into_vector_db()
    
    return jsonify({"msg": "Document re-indexed"}), 200
