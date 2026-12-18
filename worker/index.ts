// Run the sender on its own (set RUN_WORKER=false for the web app).
import "dotenv/config";
import { startWorker } from "./loop";

startWorker();
