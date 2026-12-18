const notFoundHandler = (_req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not Found!"
    });
};
/**
 * Last-resort error handler so clients always get JSON (never an HTML stack page)
 * and internals are never leaked.
 */
const errorHandler = (err, _req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }
    // Malformed JSON body from express.json()
    if (err?.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Malformed JSON in request body!"
        });
    }
    if (err?.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request body is too large!"
        });
    }
    console.error("Unhandled error: ", err?.message || err);
    return res.status(500).json({
        success: false,
        message: "Internal Server Error!"
    });
};
export { notFoundHandler, errorHandler };
