from transformers import pipeline

# Load a lightweight question answering model
qa_pipeline = pipeline("question-answering", model="distilbert-base-cased-distilled-squad")

def extract_exact_answer(query: str, context: str) -> str:
    """
    Extracts a precise answer from the context using an NLP QA model.
    Returns the exact answer if confidence is high enough, else returns a clean snippet.
    """
    try:
        result = qa_pipeline(question=query, context=context)
        # If the model has reasonable confidence, return the exact answer
        if result["score"] > 0.1:
            return result["answer"]
        else:
            # Fallback to the original context snippet if confidence is very low
            return context[:300] + "..." if len(context) > 300 else context
    except Exception as e:
        print(f"[NLP Error] QA pipeline failed: {e}")
        return context[:300] + "..." if len(context) > 300 else context
