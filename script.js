async function fetchAndDownload(url, options, filename) {
  const res = await fetch(url, options);
  if (!res.ok) { alert("Failed: " + (await res.text())); return; }
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.getElementById("singleForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries(new FormData(form).entries());
  const filename = (data.name || "certificate").replace(/[^a-z0-9_\-]+/gi, "_") + ".pdf";
  await fetchAndDownload("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  }, filename);
});

document.getElementById("bulkForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await fetchAndDownload("/api/bulk", { method: "POST", body: fd }, "certificates.zip");
});
