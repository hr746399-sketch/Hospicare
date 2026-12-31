import { useState, useRef, useEffect } from "react";

import { api, useApp } from "../../Client-Side/src/shared";
import {
  BlogCard,
  blogPhoto,
  useCommunityList,
} from "../../Client-Side/src/Outreach";
const empty = {
  title: "",
  category: "Facility",
  content: "",
  photo: "",
  published: false,
};
export function BlogManager() {
  const {
      me: { user },
      show,
    } = useApp(),
    { rows, error, reload } = useCommunityList("posts");
  const [post, set] = useState(empty),
    [busy, lock] = useState(false),
    [problem, fail] = useState("");
  const editor = useRef();
  const input = useRef();
  const [file, pick] = useState(null),
    [preview, display] = useState(""),
    [clear, removeCover] = useState(false);
  const saved = blogPhoto(post, user._id, true);
  const src = file ? preview : clear ? "" : saved;
  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => display(reader.result);
    reader.onerror = () => {
      fail("Cannot read this photo. Choose a different file.");
      resetPhoto();
    };
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  function resetPhoto() {
    pick(null);
    display("");
    removeCover(false);
    if (input.current) input.current.value = "";
  }
  function choose(e) {
    const next = e.target.files?.[0];
    if (!next) return;
    display("");
    removeCover(false);
    if (
      next.size > 4 * 1024 * 1024 ||
      !next.size ||
      !["image/jpeg", "image/png", "image/webp"].includes(next.type)
    ) {
      resetPhoto();
      fail("Choose a JPG, PNG or WebP up to 4 MB.");
      return;
    }
    fail("");
    pick(next);
  }
  const field = (key) => ({
    value: post[key],
    onChange: (e) => set({ ...post, [key]: e.target.value }),
  });
  function edit(row) {
    resetPhoto();
    set(row);
    fail("");
    editor.current.scrollIntoView({ block: "start" });
  }
  async function save(row, published, remove = false) {
    if (busy) return;
    if (remove && !window.confirm("Permanently delete this blog?")) return;
    const id = row._id;
    lock(true);
    fail("");
    try {
      const data = new FormData();
      for (const key of ["title", "category", "content"])
        data.append(key, row[key]);
      data.append("published", String(published));
      if (row === post && file) data.append("cover", file);
      if (row === post && clear) data.append("removeCover", "true");
      await api(
        "posts" + (id ? "/" + id : ""),
        remove ? undefined : data,
        remove ? "DELETE" : id ? "PUT" : "POST",
      );
      if (row === post || post._id === id) {
        resetPhoto();
        set(empty);
      }
      show(
        remove ? "Blog deleted" : published ? "Blog published" : "Draft saved",
      );
      reload();
    } catch (e) {
      fail(e.message);
      show(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="oc oc-manager">
      <form
        ref={editor}
        className="card pad"
        onSubmit={(e) => {
          e.preventDefault();
          save(post, e.nativeEvent.submitter?.value === "publish");
        }}
      >
        <h3>{post._id ? "Edit blog" : "New blog"}</h3>
        <label>
          Category
          <select {...field("category")}>
            <option>Facility</option>
            <option>Program</option>
          </select>
        </label>
        <label>
          Blog title
          <input required maxLength={120} {...field("title")} />
        </label>
        <label>
          Blog content
          <textarea required rows={6} maxLength={8000} {...field("content")} />
        </label>
        <label>
          Upload blog photo (optional)
          <input
            type="file"
            ref={input}
            disabled={busy}
            accept="image/jpeg,image/png,image/webp"
            onChange={choose}
          />
        </label>
        <small>
          Choose a JPG, PNG or WebP from your device, up to 4 MB. The photo
          uploads when you save or publish. Avoid identifying residents.
        </small>
        {src && (
          <img
            key={src}
            className="oc-preview"
            alt="Blog photo preview"
            src={src}
            onError={() => {
              if (file) {
                resetPhoto();
                fail("Cannot preview this image. Choose another photo.");
              }
            }}
          />
        )}
        {(src || file || clear) && (
          <div className="oc-buttons">
            {clear ? (
              <small>Photo will be removed when saved.</small>
            ) : (
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => {
                  resetPhoto();
                  removeCover(!!saved);
                  fail("");
                }}
              >
                Remove photo
              </button>
            )}
            {(clear || file) && saved && (
              <button
                type="button"
                className="plain"
                disabled={busy}
                onClick={() => {
                  resetPhoto();
                  fail("");
                }}
              >
                Restore saved photo
              </button>
            )}
          </div>
        )}
        <div className="oc-buttons">
          <button disabled={busy} value="publish">
            {post.published ? "Update blog" : "Publish blog"}
          </button>
          <button disabled={busy} value="draft" className="outline">
            {post.published ? "Move to draft" : "Save draft"}
          </button>
          {post._id && (
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => edit(empty)}
            >
              Cancel edit
            </button>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
      </form>
      <h3>Your blogs</h3>
      {error ? (
        <p role="alert">
          {error} <button onClick={reload}>Retry</button>
        </p>
      ) : !rows ? (
        <p>Loading blogs…</p>
      ) : !rows.length ? (
        <p>No blogs yet.</p>
      ) : (
        rows.map((row) => (
          <div key={row._id} className="oc-entry">
            <strong>{row.published ? "Published" : "Draft"}</strong>
            <BlogCard post={row} org={user._id} owner />
            <div className="oc-buttons">
              <button disabled={busy} onClick={() => edit(row)}>
                Edit
              </button>
              <button
                disabled={busy}
                className="outline"
                onClick={() => save(row, !row.published)}
              >
                {row.published ? "Unpublish" : "Publish"}
              </button>
              <button
                disabled={busy}
                className="plain"
                onClick={() => save(row, false, true)}
              >
                Delete
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
