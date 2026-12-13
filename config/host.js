module.exports = {
    cdnUrl: process.env.CDN_URL || "http://77.90.25.133:9090",
    host: process.env.HOST || "0.0.0.0",
    port: Number(process.env.PORT || 3000)
};
