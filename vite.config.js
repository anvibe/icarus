// relative paths, so the build works from any folder (GitHub Pages serves it under /icarus/)
export default { base: './', server: { port: Number(process.env.PORT) || 5173 } };
