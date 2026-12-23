"""Gift cards. Balance = starting value minus the expenses linked to the card, so editing or deleting an expense updates the balance by itself."""
from __future__ import annotations

from datetime import date

from flask import Blueprint, g, jsonify, request

from house import _db

bp = Blueprint("giftcards", __name__)
EPS = 0.004


def _f(v, d=None):
    try:
        return float(v)
    except (TypeError, ValueError):
        return d


def _iso(v):
    try:
        return date.fromisoformat(str(v)).isoformat()
    except ValueError:
        return None


def _card(db, r, today: date) -> dict:
    used = db.execute("SELECT COALESCE(SUM(t.amount),0) FROM gift_card_links l JOIN transactions t ON t.id=l.transaction_id WHERE l.gift_card_id=?", (r["id"],)).fetchone()[0]
    bal = round(r["initial_amount"] - used, 2)
    days = (date.fromisoformat(r["expiry_date"]) - today).days if r["expiry_date"] else None
    status = "voided" if r["voided_at"] else "used" if bal <= EPS else "expired" if (days is not None and days < 0) else "active"
    hist = [dict(x) for x in db.execute("SELECT t.id, t.date, t.purchase, t.category, t.amount FROM gift_card_links l JOIN transactions t ON t.id=l.transaction_id "
                                        "WHERE l.gift_card_id=? ORDER BY t.date DESC, t.id DESC LIMIT 10", (r["id"],))]
    return {"id": r["id"], "name": r["name"], "initial_amount": r["initial_amount"], "balance": max(bal, 0.0), "used": round(used, 2), "status": status,
            "expiry_date": r["expiry_date"], "days_left": days, "note": r["note"], "history": hist}


@bp.get("/api/giftcards")
def giftcards_list():
    db, today = _db(), date.today()
    cards = [_card(db, r, today) for r in db.execute("SELECT * FROM gift_cards WHERE user_id=? ORDER BY id", (g.uid,)).fetchall()]
    order = {"active": 0, "expired": 1, "used": 2, "voided": 3}
    cards.sort(key=lambda c: (order[c["status"]], c["days_left"] if c["days_left"] is not None else 10**6, c["name"].lower()))
    return jsonify({"cards": cards, "total_available": round(sum(c["balance"] for c in cards if c["status"] == "active"), 2)})


def _fields(d):
    name = str(d.get("name", "")).strip()[:60]
    amt = _f(d.get("initial_amount"))
    exp = _iso(d["expiry_date"]) if d.get("expiry_date") else None
    return name, amt, exp, str(d.get("note", ""))[:160]


@bp.post("/api/giftcards")
def giftcard_create():
    name, amt, exp, note = _fields(request.get_json(silent=True) or {})
    if not name or not amt or amt <= 0:
        return jsonify({"error": "Add the store/name and the card's value"}), 400
    db = _db()
    db.execute("INSERT INTO gift_cards (user_id, name, initial_amount, expiry_date, note) VALUES (?,?,?,?,?)", (g.real_uid, name, amt, exp, note))
    db.commit()
    return jsonify({"ok": True})


@bp.put("/api/giftcards/<int:cid>")
def giftcard_update(cid: int):
    name, amt, exp, note = _fields(request.get_json(silent=True) or {})
    db = _db()
    r = db.execute("SELECT * FROM gift_cards WHERE id=? AND user_id=?", (cid, g.real_uid)).fetchone()
    if not r:
        return jsonify({"error": "Gift card not found"}), 404
    used = _card(db, r, date.today())["used"]
    if not name or not amt or amt <= 0:
        return jsonify({"error": "Add the store/name and the card's value"}), 400
    if amt < used - EPS:
        return jsonify({"error": f"This card has already been used for ${used:,.2f}, so its value can't be lower than that"}), 400
    db.execute("UPDATE gift_cards SET name=?, initial_amount=?, expiry_date=?, note=? WHERE id=?", (name, amt, exp, note, cid))
    db.commit()
    return jsonify({"ok": True})


@bp.post("/api/giftcards/<int:cid>/void")
def giftcard_void(cid: int):
    db = _db()
    void = bool((request.get_json(silent=True) or {}).get("void", True))
    db.execute("UPDATE gift_cards SET voided_at=? WHERE id=? AND user_id=?", (date.today().isoformat() if void else None, cid, g.real_uid))
    db.commit()
    return jsonify({"ok": True})


@bp.delete("/api/giftcards/<int:cid>")
def giftcard_delete(cid: int):
    db = _db()
    if db.execute("SELECT 1 FROM gift_card_links WHERE gift_card_id=?", (cid,)).fetchone():
        return jsonify({"error": "This card has been used on expenses — void it instead so your history stays accurate"}), 400
    db.execute("DELETE FROM gift_cards WHERE id=? AND user_id=?", (cid, g.real_uid))
    db.commit()
    return jsonify({"ok": True})


@bp.post("/api/giftcards/spend")
def giftcard_spend():
    """Log an expense paid by a gift card. If it costs more than the card holds, the card is used up and the rest goes on another method."""
    d, db, me = request.get_json(silent=True) or {}, _db(), g.real_uid
    row = db.execute("SELECT * FROM gift_cards WHERE id=? AND user_id=?", (d.get("gift_card_id"), me)).fetchone()
    amt = _f(d.get("amount"), 0)
    if not row:
        return jsonify({"error": "Pick one of your gift cards"}), 400
    if amt <= 0:
        return jsonify({"error": "Enter an amount above 0"}), 400
    c = _card(db, row, date.today())
    if c["status"] != "active":
        return jsonify({"error": f"This gift card is {c['status']}"}), 400
    cat = str(d.get("category", "")).strip()
    if not cat:
        return jsonify({"error": "Pick a category"}), 400
    ctype = d.get("cost_type") if d.get("cost_type") in ("fixed", "variable") else "variable"
    day, purchase, note = _iso(d.get("date")) or date.today().isoformat(), (str(d.get("purchase") or cat).strip() or cat)[:120], str(d.get("note", ""))[:200]
    gift_part = round(min(amt, c["balance"]), 2)
    rest = round(amt - gift_part, 2)
    rest_pm = d.get("rest_method") if d.get("rest_method") in ("debit", "credit", "cash") else "debit"

    def ins(amount, pm, cc, nt):
        return db.execute("INSERT INTO transactions (amount, date, category, cost_type, purchase, note, payment_method, credit_card, is_recurring, user_id) VALUES (?,?,?,?,?,?,?,?,0,?)",
                          (amount, day, cat, ctype, purchase, nt, pm, cc, me)).lastrowid
    tid = ins(gift_part, "gift_card", row["name"], note)
    db.execute("INSERT INTO gift_card_links (transaction_id, gift_card_id) VALUES (?,?)", (tid, row["id"]))
    parts = [{"amount": gift_part, "method": "gift_card"}]
    if rest > EPS:
        ins(rest, rest_pm, None, (note + " " if note else "") + "(remainder after gift card)")
        parts.append({"amount": rest, "method": rest_pm})
    db.commit()
    left = round(c["balance"] - gift_part, 2)
    return jsonify({"ok": True, "parts": parts, "card": row["name"], "balance_after": left, "used_up": left <= EPS})


@bp.post("/api/transactions/<int:tid>/payment")
def change_payment(tid: int):
    """Change how an existing expense was paid (debit / credit card / gift card / cash) without deleting and re-entering it."""
    d, db, me = request.get_json(silent=True) or {}, _db(), g.real_uid
    tx = db.execute("SELECT id, amount FROM transactions WHERE id=? AND user_id=?", (tid, me)).fetchone()
    if not tx:
        return jsonify({"error": "Expense not found"}), 404
    method = d.get("method")
    if method not in ("debit", "credit", "cash", "gift_card"):
        return jsonify({"error": "Choose debit, credit card, gift card or cash"}), 400
    if method == "gift_card":
        row = db.execute("SELECT * FROM gift_cards WHERE id=? AND user_id=?", (d.get("gift_card_id"), me)).fetchone()
        if not row or row["voided_at"]:
            return jsonify({"error": "Pick one of your gift cards that is still valid"}), 400
        linked = db.execute("SELECT gift_card_id FROM gift_card_links WHERE transaction_id=?", (tid,)).fetchone()
        avail = _card(db, row, date.today())["balance"] + (tx["amount"] if linked and linked[0] == row["id"] else 0)
        if tx["amount"] > avail + EPS:
            return jsonify({"error": f"{row['name']} only has ${avail:,.2f} left, and this expense is ${tx['amount']:,.2f}"}), 400
        db.execute("DELETE FROM gift_card_links WHERE transaction_id=?", (tid,))
        db.execute("INSERT INTO gift_card_links (transaction_id, gift_card_id) VALUES (?,?)", (tid, row["id"]))
        db.execute("UPDATE transactions SET payment_method='gift_card', credit_card=? WHERE id=?", (row["name"], tid))
    else:
        cc = str(d.get("credit_card") or "").strip() if method == "credit" else ""
        if cc and not db.execute("SELECT 1 FROM credit_cards WHERE user_id=? AND nickname=?", (me, cc)).fetchone():
            return jsonify({"error": "That credit card isn't in your list"}), 400
        db.execute("DELETE FROM gift_card_links WHERE transaction_id=?", (tid,))  # frees up any gift card this expense was using
        db.execute("UPDATE transactions SET payment_method=?, credit_card=? WHERE id=?", (method, cc or None, tid))
    db.commit()
    return jsonify({"ok": True})
