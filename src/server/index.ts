import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 4327);
createApp().listen(port, "127.0.0.1", () => {
  console.log(`SafetyCase API listening on http://127.0.0.1:${port}`);
});
