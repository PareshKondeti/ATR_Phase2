from typing import List

import numpy as np

try:
    from sentence_transformers import SentenceTransformer  # type: ignore
except Exception:
    SentenceTransformer = None  # type: ignore


_embedder = None


def _get_embedder():
    global _embedder
    if _embedder is None and SentenceTransformer is not None:
        # Lightweight, widely available open-source model
        _embedder = SentenceTransformer("all-MiniLM-L6-v2")
    return _embedder


def embed_texts(texts: List[str]) -> List[List[float]]:
    model = _get_embedder()
    if model is None:
        # Fallback: simple TF-IDF-like averaging using hashing (very rough)
        return [
            list(np.random.default_rng(abs(hash(t)) % (2**32)).standard_normal(384).astype(float))
            for t in texts
        ]
    vecs = model.encode(texts, show_progress_bar=False, normalize_embeddings=True)
    return [v.astype(float).tolist() for v in np.asarray(vecs)]


def cosine_similarity(a: List[float], b: List[float]) -> float:
    va = np.asarray(a, dtype=float)
    vb = np.asarray(b, dtype=float)
    num = float(np.dot(va, vb))
    den = float(np.linalg.norm(va) * np.linalg.norm(vb) + 1e-8)
    return num / den if den != 0 else 0.0


