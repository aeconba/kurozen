import { describe, expect, it } from "vitest";
import type { PublicReview } from "@/lib/aftersale";
import { orderForListing } from "./buyer-reviews";

const review = (id: string, listingId: string): PublicReview => ({ id, listingId, name: "Ayşe K.", title: "x", rating: 5, text: "Tertemiz geldi.", at: "" });

describe("orderForListing", () => {
  it("puts the review of this listing's buyer first and keeps the others newest first", () => {
    const list = [review("a", "l1"), review("b", "l2"), review("c", "l3")];
    expect(orderForListing(list, "l2").map((item) => item.id)).toEqual(["b", "a", "c"]);
    expect(orderForListing(list).map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(orderForListing(list, "yok").map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});
