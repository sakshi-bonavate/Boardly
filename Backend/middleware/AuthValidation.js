const Joi = require("joi");

const validateBody = (schema) => (req, res, next) => {
    const { error } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({
            message: error.details[0].message,
            success: false,
        });
    }
    next();
};

const signupSchema = Joi.object({
    username: Joi.string().trim().min(3).max(100).required(),
    email: Joi.string().trim().email().required(),
    password: Joi.string().min(6).max(100).required(),
});

const loginSchema = Joi.object({
    email: Joi.string().trim().email().required(),
    password: Joi.string().min(6).max(100).required(),
});

module.exports = {
    signupValidation: validateBody(signupSchema),
    loginValidation: validateBody(loginSchema),
};
