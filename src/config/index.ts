import dotenv from "dotenv";
import path from "path";

dotenv.config({
  path: path.join(process.cwd(), ".env"),
});

const config = {
  port: Number(process.env.PORT) || 5000,
  connectionString: process.env.DATABASE_URL as string,
  jwtSecret: (process.env.JWT_SECRET ?? process.env.PRIVATE_KEY) as string,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
};

export default config;
