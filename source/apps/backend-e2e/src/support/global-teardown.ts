module.exports = async function () {
  globalThis.__BACKEND__?.kill();
};
