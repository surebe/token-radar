// The shipped dashboard/app.js is the readable src/app.js, mechanically
// minified (Bun.build: whitespace + syntax, identifiers preserved).
// Re-running this reproduces dashboard/app.js byte-identically.
//   bun minify-app.mjs
const res = await Bun.build({
  entrypoints: [new URL('./src/app.js', import.meta.url).pathname],
  minify: { whitespace: true, syntax: true, identifiers: false },
});
if (!res.success) {
  console.error(res.logs);
  process.exit(1);
}
const text = await res.outputs[0].text();
await Bun.write(new URL('./dashboard/app.js', import.meta.url).pathname, text);
console.log(`dashboard/app.js: ${text.length} bytes`);
