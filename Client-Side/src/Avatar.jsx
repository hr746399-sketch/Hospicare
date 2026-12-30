import { useState } from "react";
import { api, useApp, names, Form, Field } from "./shared";

export function Avatar({ size = 52, preview }) {
  const { me: { role, user } } = useApp();
  const src = preview || (user.avatarFile && "/api/avatar?v=" + encodeURIComponent(user.avatarFile));
  const initials = (user[names[role]] || role).trim().split(/\s+/).slice(0,2).map(x => x[0]).join("").toUpperCase();
  const style = {width:size, height:size, fontSize:size*.36};
  return src ? <img className="hc-avatar" style={style} src={src} alt="Profile photo" />
    : <span className="hc-avatar" style={style} aria-hidden="true">{initials}</span>;
}

export function PhotoEditor() {
  const { refresh, show } = useApp();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [revision, change] = useState(0);
  function choose(e) {
    const input = e.target, file = input.files[0];
    setPreview("");
    setError("");
    if (!file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 4*1024*1024) {
      input.value = "";
      setError("Choose a JPG, PNG or WebP up to 4 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (input.files[0] === file) setPreview(reader.result); };
    reader.readAsDataURL(file);
  }
  return <Form className="card pad photo-editor" reset key={revision} button="Update profile photo"
    submit={async ({file}) => {
      const form = new FormData();
      form.append("file", file);
      await api("avatar", form);
      await refresh();
      setPreview("");
      change(x => x+1);
      show("Profile photo updated.");
    }}>
    <div className="photo-heading"><Avatar size={76} preview={preview} />
      <div><strong>Profile photo</strong><small>Only visible to you</small></div>
    </div>
    <Field label="JPG, PNG or WebP · Up to 4 MB" name="file" type="file" accept="image/jpeg,image/png,image/webp" onChange={choose}/>
    {error && <small role="alert">{error}</small>}
    {preview && <button type="button" className="outline" onClick={() => {setPreview(""); change(x => x+1);}}>Cancel</button>}
  </Form>;
}
