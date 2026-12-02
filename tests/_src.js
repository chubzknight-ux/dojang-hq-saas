// Kode aplikasi web (index.html + js/*.js) digabung jadi satu teks, untuk test yang mengambil blok kode bertanda
// (mis. ==COACH-START== ... ==COACH-END==) langsung dari sumbernya.
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");
function appSource() {
  const js = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js")).sort().map(f => fs.readFileSync(path.join(ROOT, "js", f), "utf8"));
  return [fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), ...js].join("\n");
}
module.exports = { appSource };
