import User from "../models/user.model.js";
import { verifyAuthToken } from "../utils/auth.utils.js";
const authMiddleware = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        const bearerToken =
            authHeader && authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : undefined;
        const token = req.cookies?.token || bearerToken;
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access, token is missing!"
            });
        }
        const decoded = verifyAuthToken(token);
        if (!decoded) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access, invalid or expired token!"
            });
        }
        const user = await User.findOne({ id: decoded.id });
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access, user not found!"
            });
        }
        // A password change revokes every session that started before it
        if (user.passwordChangedAt && decoded.iat !== undefined) {
            const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
            if (decoded.iat < changedAtSeconds) {
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized access, password was changed. Please login again!"
                });
            }
        }
        req.user = {
            id: user.id,
            name: user.name,
            email: user.email
        };
        return next();
    } catch (err) {
        console.log(`Auth Middleware is failed: `, err.message);
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
};
export { authMiddleware };
