import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";

const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d!@#$%^&*()_+\-=]{6,25}$/;
const bcryptHashPattern = /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const passwordValidationMessage =
  "Password must contain at least one letter and one number, no spaces.";

const userSchema = new mongoose.Schema(
  {
    userName: {
      type: Schema.Types.String,
      required: [true, "username is required!"],
      minlength: [3, "username must be least 3 characters!"],
      maxlength: [20, "username max 20 characters"],
      trim: true,
      unique: true,
    },
    email: {
      type: Schema.Types.String,
      trim: true,
      lowercase: true,
      sparse: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },
    phone: {
      type: Schema.Types.String,
      trim: true,
      default: "",
    },
    name: {
      type: Schema.Types.String,
      trim: true,
      maxlength: [100, "Name max 100 characters"],
      default: "",
    },
    password: {
      type: Schema.Types.String,
      required: [true, "password is required!"],
      minlength: [6, "Password must be at least 6 characters"],
      trim: true,
      validate: {
        validator(pwd) {
          // Query updates receive the hash. Document saves validate before hashing.
          return (this instanceof mongoose.Query ? bcryptHashPattern : passwordPattern).test(pwd);
        },
<<<<<<< HEAD
        message: passwordValidationMessage,
=======
        message:
          "Mật khẩu phải chứa ít nhất một chữ cái và một chữ số, không có khoảng trắng",
>>>>>>> 5955090 (feat: implement multi-branch RBAC spec, stock ledger, price history, and Vietnamese messages)
      },
      select: false,
    },
    role: {
      type: Schema.Types.String,
      enum: ["admin", "manager", "staff"],
      default: "staff",
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },
    status: {
      type: Schema.Types.String,
      enum: ["active", "inactive"],
      default: "active",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    refresh_token: {
      type: String,
      select: false,
      default: null,
    },
    previous_refresh_token: {
      type: String,
      select: false,
      default: null,
    },
    token_updated_at: {
      type: Date,
      select: false,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

userSchema.index({ createdAt: -1 });

// Instance method
userSchema.methods.toJSON = function () {
  const userObject = this.toObject();
  delete userObject.password;
  delete userObject.refresh_token;
  return userObject;
};

userSchema.methods.comparePassword = async function (candidate) {
  return await bcrypt.compare(candidate, this.password);
};

// middleware hash password
userSchema.pre("save", async function (next) {
  try {
    if (!this.isModified("password")) return next();
    this.password = await bcrypt.hash(this.password, 10);
    return next();
  } catch (error) {
    return next(error);
  }
});

//static method
userSchema.statics = {
  async createUser(data) {
    const user = new this(data);
    await user.save();
    return user;
  },
  async findUserById(id) {
    const user = await this.findById(id).lean();
    if (!user) {
      throw new Error("Không tìm thấy người dùng");
    }
    return user;
  },
  async findAllUsers() {
    return this.find().lean();
  },

  async findAllUsersPaginated(options = {}) {
    const { search, role, status, branchId, page = 1, limit = 20 } = options;

    const query = {};

    // Search by userName or name
    if (search && search.trim()) {
      query.$or = [
        { userName: { $regex: search, $options: "i" } },
        { name: { $regex: search, $options: "i" } },
      ];
    }

    // Filter by role
    if (role) {
      query.role = role;
    }

    // Filter by status
    if (status) {
      query.status = status;
    }

    // Filter by branch
    if (branchId) {
      query.branchId = branchId;
    }

    const total = await this.countDocuments(query);
    const skip = (page - 1) * limit;

    const data = await this.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },
  async findUserByEmail(email) {
    return this.findOne({ email: email.toLowerCase() })
      .select("+password")
      .lean();
  },
  async findUsersByName(name) {
    return this.find({ userName: new RegExp(name, "i") }).lean();
  },
  async updateUser(id, data) {
    const update = { ...data };
    if (update.password) {
      if (!passwordPattern.test(update.password)) {
        throw new Error(passwordValidationMessage);
      }
      update.password = await bcrypt.hash(update.password, 10);
    }

    const user = await this.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    });
    if (!user) {
      throw new Error("Không tìm thấy dữ liệu");
    }
    return user;
  },
  async deleteUser(id) {
    return this.findByIdAndDelete(id);
  },

  async getUserStats() {
    const total = await this.countDocuments();
    const active = await this.countDocuments({ status: "active" });
    const inactive = await this.countDocuments({ status: "inactive" });

    return {
      total,
      active,
      inactive,
    };
  },
};

export const User = mongoose.model("User", userSchema);
