from typing import List

try:
    from transformers import pipeline  # type: ignore
except Exception:
    pipeline = None  # type: ignore

_generator = None


def _get_generator():
    global _generator
    if _generator is None and pipeline is not None:
        # FLAN-T5 base is lightweight and good for instruction following
        _generator = pipeline("text2text-generation", model="google/flan-t5-base")
    return _generator


def _truncate_tokens(text: str, max_tokens: int = 480) -> str:
    # Approximate tokenization by whitespace; fast and good enough for clipping
    parts = text.split()
    if len(parts) <= max_tokens:
        return text
    return " ".join(parts[:max_tokens])


def answer_with_context(question: str, contexts: List[str]) -> str:
    ctx = "\n".join(contexts[:5])
    ctx = _truncate_tokens(ctx, max_tokens=480)
    prompt = (
        "Use the context to answer the question in a few sentences with specifics.\n"
        f"Context:\n{ctx}\n\nQuestion: {question}\nAnswer:"
    )
    gen = _get_generator()
    if gen is None:
        # Fallback: join top context snippet
        from textwrap import shorten
        return shorten(ctx, width=400, placeholder="...") or "I don't have enough context."
    out = gen(prompt, max_length=192, do_sample=False, num_beams=4)
    if isinstance(out, list) and out:
        return out[0].get("generated_text", "").strip()
    return ""


