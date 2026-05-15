// utils/getNextId.js
import Counter from "../models/Counter.js";

export async function getNextId(name) {
  const counter = await Counter.findOneAndUpdate(
    { name },
    { $inc: { value: 1 } },
    { new: true, upsert: true }
  );
  return counter.value;
}