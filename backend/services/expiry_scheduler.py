import os
import time
from datetime import datetime
from apscheduler.schedulers.background import BackgroundScheduler
from database.db import get_db_connection
from services.vector_service import clear_index
from services.vector_loader import load_chunks_into_vector_db

def _check_and_expire_documents():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    now = datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
    
    expired_docs = cursor.execute("""
        SELECT id, filename FROM documents 
        WHERE expires_at IS NOT NULL 
        AND expires_at <= ? 
        AND status != 'EXPIRED'
    """, (now,)).fetchall()
    
    if expired_docs:
        for doc in expired_docs:
            doc_id = doc["id"]
            filename = doc["filename"]
            
            # 1. Update status
            cursor.execute("UPDATE documents SET status='EXPIRED' WHERE id=?", (doc_id,))
            
            # 2. Delete chunks
            cursor.execute("DELETE FROM document_chunks WHERE document_id=?", (doc_id,))
            
            # 3. Delete file
            filepath = os.path.join("uploads", filename)
            if os.path.exists(filepath):
                try:
                    os.remove(filepath)
                except Exception as e:
                    print(f"[Expiry] Failed to remove file {filepath}: {e}")
            
            # 4. Notify Admins
            cursor.execute("""
                INSERT INTO notifications (target_role, message, type)
                VALUES ('SuperAdmin', ?, 'EXPIRY_ALERT')
            """, (f"Document '{filename}' has expired and was removed automatically.",))
            
            print(f"[Expiry] Expired document {doc_id} - {filename}")
            
        conn.commit()
        
        # 5. Rebuild FAISS
        clear_index()
        load_chunks_into_vector_db()

    conn.close()

def start_scheduler():
    scheduler = BackgroundScheduler()
    # Run every minute to quickly check for expired documents
    scheduler.add_job(func=_check_and_expire_documents, trigger="interval", minutes=1)
    scheduler.start()
    print("[ExpiryScheduler] Started background document expiry scheduler.")
