import { Heart, Star } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { api, useApp, names } from "./shared";

export function useFavourites(me, show, nav) {
  const [saved, setSaved] = useState([]),
    locking = useRef(new Set());
  const user = me?.user;
  useEffect(() => {
    setSaved(user?.favourites || []);
    locking.current = new Set();
  }, [user?._id]);
  async function toggle(role, id) {
    if (!user) {
      nav(
        "/login?next=" +
          encodeURIComponent(
            (role === "hospital"
              ? "/hospitalDetails/"
              : "/details/" + role + "/") + id,
          ),
      );
      show("Sign in as a patient to save favourites.");
      return;
    }
    if (!user.reviewPassed || user.approvalStatus !== "Approved") {
      nav("/dashboard");
      show("Complete verification to save favourites.");
      return;
    }
    const key = role + ":" + id,
      locks = locking.current;
    if (locks.has(key)) return;
    locks.add(key);
    const add = !saved.includes(key);
    const update = (on) =>
      setSaved((prev) =>
        on ? [...new Set([...prev, key])] : prev.filter((x) => x !== key),
      );
    update(add);
    try {
      await api("favourites/" + role + "/" + id, { saved: add }, "PUT");
      if (locks === locking.current)
        show(add ? "Added to favourites" : "Removed from favourites");
    } catch (e) {
      if (locks === locking.current) {
        update(!add);
        show(e.message);
      }
    } finally {
      locks.delete(key);
    }
  }
  return { saved, toggle };
}
export function HeartButton({ role, item, inline = false }) {
  const { favourites } = useApp();
  if (!favourites) return null;
  const active = favourites.saved.includes(role + ":" + item._id);
  return (
    <button
      type="button"
      className={"fav-heart " + (inline ? "inline-heart" : "")}
      aria-pressed={active}
      aria-label={
        (active ? "Remove from favourites: " : "Add to favourites: ") +
        item[names[role]]
      }
      onClick={() => favourites.toggle(role, item._id)}
    >
      <Heart size={20} fill={active ? "currentColor" : "none"} />
      {inline && (active ? "Saved" : "Save")}
    </button>
  );
}
export function Rating({ rating }) {
  const count = rating?.count || 0,
    score = rating?.average || 0;
  return (
    <div
      className="listing-stars"
      aria-label={
        count
          ? score.toFixed(1) + " out of 5 from " + count + " reviews"
          : "No reviews yet"
      }
    >
      <span aria-hidden="true" className="stars-track">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>
            <Star />
            <i
              style={{
                width: Math.min(100, Math.max(0, (score - i) * 100)) + "%",
              }}
            >
              <Star />
            </i>
          </span>
        ))}
      </span>
      {count ? (
        <>
          <b>{score.toFixed(1)}</b>{" "}
          <span>
            ({count} {count === 1 ? "review" : "reviews"})
          </span>
        </>
      ) : (
        "No reviews yet"
      )}
    </div>
  );
}
