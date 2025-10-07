import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  expenses: defineTable({
    date: v.string(),
    category: v.string(),
    amount: v.number(),
    payments: v.array(
      v.object({
        name: v.string(),
        amount: v.number(),
      })
    ),
  }),

  defaults: defineTable({
    name: v.string(),       // category name
    amount: v.number(),     // default starting amount
    payments: v.optional(
      v.array(
        v.object({
          name: v.string(),
          amount: v.number(),
        })
      )
    ),
  }),
});
