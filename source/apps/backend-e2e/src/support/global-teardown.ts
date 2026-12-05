module.exports = async function () {
  globalThis.__BACKEND__?.forEach((p) => p.kill());
};
