import { J, authenticate } from "./_auth.js";

const REPO = "chubzknight-ux/dojang-hq-saas";

const b64 = str => {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

async function gh(token, path, opt = {}) {
  const res = await fetch("https://api.github.com/repos/" + REPO + path, {
    ...opt,
    headers: {
      "Authorization": "Bearer " + token,
      "Accept": "application/vnd.github+json",
      "User-Agent": "Dojang-HQ-SaaS-Updater",
      "Content-Type": "application/json",
      ...(opt.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || ("GitHub HTTP " + res.status));
  return data;
}

export async function onRequestPost({ env, request }) {
  const auth = await authenticate(env, request);
  if (!auth.ok || auth.role !== "superadmin") {
    return J({ error: "Hanya Super Admin yang dapat melakukan update aplikasi" }, 403);
  }

  const body = await request.json().catch(() => null);
  if (!body || !body.token || !Array.isArray(body.files) || !body.files.length) {
    return J({ error: "Token GitHub atau daftar file tidak lengkap" }, 400);
  }

  // Path file: hanya path relatif biasa di repo (tanpa "..", tanpa awalan "/"), supaya tidak bisa memanggil endpoint GitHub lain
  const okPath = p => typeof p === "string" && p.length <= 200 && /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(p) && !p.split("/").some(x => x === ".." || x === "." || x === ".git");
  if (body.files.length > 60 || !body.files.every(f => f && okPath(f.path) && typeof f.content === "string" && f.content.length < 3000000))
    return J({ error: "Daftar file tidak valid (path relatif biasa, maks 60 file)." }, 400);
  const token = String(body.token).trim();
  // Selalu lewat Pull Request: kode yang ditempel bisa berasal dari salinan lama dan menghapus perubahan terbaru di main.
  const mode = "pr";
  const title = String(body.title || "Update fitur Dojang HQ SaaS").trim().slice(0, 120);

  try {
    let targetBranch = "main";
    if (mode === "pr") {
      const mainRef = await gh(token, "/git/ref/heads/main");
      targetBranch = "update-" + Date.now().toString(36);
      await gh(token, "/git/refs", {
        method: "POST",
        body: JSON.stringify({ ref: "refs/heads/" + targetBranch, sha: mainRef.object.sha })
      });
    }

    for (const f of body.files) {
      if (!f.path || typeof f.content !== "string") continue;
      let sha = undefined;
      try {
        const cur = await gh(token, "/contents/" + f.path + "?ref=" + targetBranch);
        sha = cur.sha;
      } catch (e) {}
      await gh(token, "/contents/" + f.path, {
        method: "PUT",
        body: JSON.stringify({
          message: title + " (" + f.path + ")",
          content: b64(f.content),
          branch: targetBranch,
          ...(sha ? { sha } : {})
        })
      });
    }

    if (mode === "pr") {
      const pr = await gh(token, "/pulls", {
        method: "POST",
        body: JSON.stringify({
          title,
          head: targetBranch,
          base: "main",
          body: "Pembaruan otomatis dari Panel Super Admin Dojang HQ SaaS."
        })
      });
      return J({ ok: true, mode: "pr", prUrl: pr.html_url, branch: targetBranch });
    }

    return J({ ok: true, mode: "direct", branch: "main" });
  } catch (err) {
    return J({ error: err.message || "Gagal update ke GitHub" }, 500);
  }
}