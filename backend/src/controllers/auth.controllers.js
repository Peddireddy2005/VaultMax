import {
    changePasswordService,
    getProfileService,
    loginService,
    registerService,
    updateProfileService
} from "../services/auth.services.js";
import { getAuthCookieOptions } from "../utils/auth.utils.js";
/**
 * - POST /api/v1/auth/register
 * @body { name, email, password }
 * - USER REGISTER CONTROLLER
 * - Validate Request
 * - Send the data to RegisterService
 * - Attach Cookie
 * - Send Response
 */
const registerController = async (req, res) => {
    const data = req.body || {};
    if (!data.name || !data.email || !data.password) {
        return res.status(400).json({
            success: false,
            message: "Name, Email, Password is required!"
        });
    }
    const result = await registerService(data.name, data.email, data.password);
    if (result.success && result.token) {
        res.cookie("token", result.token, getAuthCookieOptions());
    }
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.user && { user: result.user }),
        ...(result.token && { token: result.token })
    });
};
/**
 * - POST /api/v1/auth/login
 * @body { email, password }
 * - USER LOGIN CONTROLLER
 * - Validate Request
 * - Send the data to LoginService
 * - Attach Cookie
 * - Send Response
 */
const loginController = async (req, res) => {
    const data = req.body || {};
    if (!data.email || !data.password) {
        return res.status(400).json({
            success: false,
            message: "Email, Password are required!"
        });
    }
    const result = await loginService(data.email, data.password);
    if (result.success && result.token) {
        res.cookie("token", result.token, getAuthCookieOptions());
    }
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.user && { user: result.user }),
        ...(result.token && { token: result.token })
    });
};
/**
 * - POST /api/v1/auth/logout
 * - USER LOGOUT CONTROLLER
 * - Clear auth token cookie
 * - Send Response
 */
const logoutController = async (_req, res) => {
    const { maxAge: _maxAge, ...clearCookieOptions } = getAuthCookieOptions();
    res.clearCookie("token", clearCookieOptions);
    return res.status(200).json({
        success: true,
        message: "User Logout Successfully!"
    });
};
/**
 * - GET /api/v1/auth/me
 * - USER PROFILE CONTROLLER
 * - Validate Authenticated User
 * - Send the userId to getProfileService
 * - Send Response
 */
const getMeController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getProfileService(req.user.id);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.user && { user: result.user })
    });
};
/**
 * - PATCH /api/v1/auth/me
 * @body { name }
 * - UPDATE PROFILE CONTROLLER
 */
const updateMeController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.name) {
        return res.status(400).json({
            success: false,
            message: "Name is required!"
        });
    }
    const result = await updateProfileService(req.user.id, data.name);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.user && { user: result.user })
    });
};
/**
 * - POST /api/v1/auth/change-password
 * @body { currentPassword, newPassword }
 * - CHANGE PASSWORD CONTROLLER (re-issues the auth cookie/token)
 */
const changePasswordController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.currentPassword || !data.newPassword) {
        return res.status(400).json({
            success: false,
            message: "currentPassword and newPassword are required!"
        });
    }
    const result = await changePasswordService(req.user.id, data.currentPassword, data.newPassword);
    if (result.success && result.token) {
        res.cookie("token", result.token, getAuthCookieOptions());
    }
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.user && { user: result.user }),
        ...(result.token && { token: result.token })
    });
};
export {
    registerController,
    loginController,
    logoutController,
    getMeController,
    updateMeController,
    changePasswordController
};
