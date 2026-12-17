import "dotenv/config";
import { ensureSeed } from "./store";

ensureSeed()
  .then(() => {
    console.log("[Seed] Store data ready");
    process.exit(0);
  })
  .catch(error => {
    console.error("[Seed] Failed:", error);
    process.exit(1);
  });
