import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { api, useApp } from "../../Client-Side/src/shared";
import { BlogCard, useCommunityList } from "../../Client-Side/src/Outreach";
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
  const files = user.gallery || [];
  const field = (key) => ({
    value: post[key],
    onChange: (e) => set({ ...post, [key]: e.target.value }),
  });
  function edit(row) {
    set({ ...row, photo: files.includes(row.photo) ? row.photo : "" });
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
      await api(
        "posts" + (id ? "/" + id : ""),
        remove
          ? undefined
          : {
              ...row,
              published,
              photo: files.includes(row.photo) ? row.photo : "",
            },
        remove ? "DELETE" : id ? "PUT" : "POST",
      );
      if (row === post || post._id === id) set(empty);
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
          Cover photo (optional)
          <select {...field("photo")}>
            <option value="">No cover</option>
            {files.map((f, i) => (
              <option key={f} value={f}>
                Gallery photo {i + 1}
              </option>
            ))}
          </select>
        </label>
        {post.photo && (
          <img
            className="oc-preview"
            alt="Selected cover"
            src={"/api/gallery/ngo/" + user._id + "/" + post.photo}
          />
        )}
        <small>
          Use public facility photos. Leave out private details of residents.{" "}
          <Link to="/dashboard/gallery">Manage gallery</Link>
        </small>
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
            <BlogCard
              post={{
                ...row,
                photo: files.includes(row.photo) ? row.photo : "",
              }}
              org={user._id}
            />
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
