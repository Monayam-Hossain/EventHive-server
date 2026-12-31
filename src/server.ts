import app from "./app";
import config from "./config";
import { initDB } from "./db";

const main = async () => {
  await initDB();
  app.listen(config.port, () => {
    console.log(`EventHive API listening on port ${config.port}`);
  });
};

main().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
