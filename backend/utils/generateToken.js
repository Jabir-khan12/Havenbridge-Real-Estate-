import jwt from "jsonwebtoken";

const MIN_SECRET_LENGTH = 16;

const generateToken = (id, { expiresIn = "20m" } = {}) => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      "JWT_SECRET is missing or too short (minimum 16 characters). Set it in backend/.env."
    );
  }
  return jwt.sign({ id }, secret, { expiresIn });
};

export default generateToken;
