import User from "../models/user.model.js";
import { randomUUID } from "node:crypto";
import { generateAuthToken, getPasswordError } from "../utils/auth.utils.js";
// One message for unknown email AND wrong password so the API cannot be used to enumerate accounts
const INVALID_CREDENTIALS_MESSAGE = "Invalid Email or Password!";
/**
 * - POST /api/v1/auth/register
 * @body { name, email, password }
 * @returns if true { statusCode, success, message, user, token } else { statusCode, success, message }
 * - Verify if user already existed
 * - Create User
 * - Create JWT token
 * - Send Response
 */
const registerService = async (name, email, password) => {
    try {
        const normalizedEmail = email.trim().toLowerCase();
        const trimmedName = name.trim();
        const passwordError = getPasswordError(password);
        if (passwordError) {
            return {
                statusCode: 400,
                success: false,
                message: passwordError
            };
        }
        const userExist = await User.findOne({
            email: normalizedEmail
        });
        if (userExist) {
            return {
                statusCode: 409,
                success: false,
                message: "User Already Existed!"
            };
        }
        const id = "USR-" + randomUUID();
        await User.create({
            id: id,
            name: trimmedName,
            email: normalizedEmail,
            password: password
        });
        const token = generateAuthToken(id);
        return {
            statusCode: 201,
            success: true,
            message: "User Register Successfully!",
            user: {
                id: id,
                name: trimmedName,
                email: normalizedEmail
            },
            token: token
        };
    } catch (err) {
        if (err?.name === "ValidationError") {
            return {
                statusCode: 400,
                success: false,
                message: err.message
            };
        }
        console.log(`Register Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - POST /api/v1/auth/login
 * @body { email, password }
 * @returns if true { statusCode, success, message, user, token } else { statusCode, success, message }
 * - Check if the user Not Existed
 * - Get User and Verify the password
 * - Create JWT token
 * - Send Response
 */
const loginService = async (email, password) => {
    try {
        const normalizedEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: normalizedEmail }).select("+password");
        if (!user) {
            return {
                statusCode: 401,
                success: false,
                message: INVALID_CREDENTIALS_MESSAGE
            };
        }
        const isPasswordVerified = await user.comparePassword(password);
        if (!isPasswordVerified) {
            return {
                statusCode: 401,
                success: false,
                message: INVALID_CREDENTIALS_MESSAGE
            };
        }
        const token = generateAuthToken(user.id);
        return {
            statusCode: 200,
            success: true,
            message: "User Successfully Login!",
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            },
            token: token
        };
    } catch (err) {
        console.log(`Login Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/auth/me
 * @returns if true { statusCode, success, message, user } else { statusCode, success, message }
 * - Fetch user details by userId
 * - Send Response
 */
const getProfileService = async (userId) => {
    try {
        const user = await User.findOne({ id: userId });
        if (!user) {
            return {
                statusCode: 404,
                success: false,
                message: "User not Found!"
            };
        }
        return {
            statusCode: 200,
            success: true,
            message: "User Fetched Successfully!",
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        };
    } catch (err) {
        console.log(`Get Profile Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - PATCH /api/v1/auth/me
 * @body { name }
 * @returns { statusCode, success, message, user }
 * - Validate the new display name and save it
 */
const updateProfileService = async (userId, name) => {
    try {
        const trimmedName = name.trim().replace(/\s+/g, " ");
        if (!trimmedName) {
            return {
                statusCode: 400,
                success: false,
                message: "Name is required!"
            };
        }
        const user = await User.findOne({ id: userId });
        if (!user) {
            return {
                statusCode: 404,
                success: false,
                message: "User not Found!"
            };
        }
        user.name = trimmedName;
        await user.save();
        return {
            statusCode: 200,
            success: true,
            message: "Profile Updated Successfully!",
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        };
    } catch (err) {
        console.log(`Update Profile Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - POST /api/v1/auth/change-password
 * @body { currentPassword, newPassword }
 * @returns { statusCode, success, message, user, token }
 * - Verify the current password (400 on mismatch, NOT 401, so the client doesn't treat it as an expired session)
 * - Save the new password and stamp passwordChangedAt, which revokes all older tokens
 * - Issue a fresh token so the current device stays signed in
 */
const changePasswordService = async (userId, currentPassword, newPassword) => {
    try {
        const passwordError = getPasswordError(newPassword);
        if (passwordError) {
            return {
                statusCode: 400,
                success: false,
                message: passwordError
            };
        }
        const user = await User.findOne({ id: userId }).select("+password");
        if (!user) {
            return {
                statusCode: 404,
                success: false,
                message: "User not Found!"
            };
        }
        const isCurrentCorrect = await user.comparePassword(currentPassword);
        if (!isCurrentCorrect) {
            return {
                statusCode: 400,
                success: false,
                message: "Current password is incorrect!"
            };
        }
        if (currentPassword === newPassword) {
            return {
                statusCode: 400,
                success: false,
                message: "New password must be different from the current password!"
            };
        }
        user.password = newPassword;
        user.passwordChangedAt = new Date();
        await user.save();
        return {
            statusCode: 200,
            success: true,
            message: "Password Changed Successfully!",
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            },
            token: generateAuthToken(user.id)
        };
    } catch (err) {
        console.log(`Change Password Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
export {
    registerService,
    loginService,
    getProfileService,
    updateProfileService,
    changePasswordService
};
