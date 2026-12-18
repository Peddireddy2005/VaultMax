import mongoose from "mongoose";
import bcrypt from "bcryptjs";
const userSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: [true, "Id is required for Creating an User"],
            unique: [true, "Id already exists"],
            index: true
        },
        name: {
            type: String,
            required: [true, "Name is required for Creating an User"]
        },
        email: {
            type: String,
            required: [true, "Email is required for Creating an User"],
            unique: [true, "Email already existed"],
            lowercase: true,
            trim: true,
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Please fill a valid email address"],
            index: true
        },
        password: {
            type: String,
            required: [true, "Password is required for Creating an User"],
            minLength: [8, "Password should contain at least 8 characters"],
            select: false
        },
        systemUser: {
            type: Boolean,
            default: false,
            select: false
        },
        // Tokens issued before this moment are rejected (see auth middleware)
        passwordChangedAt: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);
userSchema.index({ id: 1, systemUser: 1 });
userSchema.index({ email: 1, systemUser: 1 });
// Model User Defined Functions
userSchema.pre("save", async function () {
    if (!this.isModified("password")) {
        return;
    }
    const hash = await bcrypt.hash(this.password, 10);
    this.password = hash;
    return;
});
userSchema.methods.comparePassword = async function (password) {
    return await bcrypt.compare(password, this.password);
};
const User = mongoose.model("user", userSchema);
export default User;
