import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { eraseCustomer } from "@/domain/privacy";
import { addFormula, addPhoto, customerProfile, photo, saveProfile } from "@/domain/profile";
import { uuidv7 } from "@/lib/uuid";
import { newSalon } from "./helpers";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

describe("customer profile", () => {
  it("keeps photos only with consent, and hides them from other salons", async () => {
    const salon = await newSalon("Care");
    const other = await newSalon("Other");
    const id = uuidv7();
    await db.forContext(salon.ctx, (tx) => tx.customer.create({ data: { id, tenantId: salon.ctx.tenantId, name: "Nadee" } }));
    await expect(addPhoto(salon, id, "before", jpeg)).rejects.toThrow("forbidden");

    const about = { preferences: "Short", allergies: "PPD dye", photoConsent: true };
    await saveProfile(salon, id, about);
    await addFormula(salon, id, "6N + 20 vol");
    const photoId = await addPhoto(salon, id, "after", jpeg);
    expect(await photo(salon, photoId)).toMatchObject({ mime: "image/jpeg" });
    expect(await photo(other, photoId)).toBeNull();
    expect(await customerProfile(other, id)).toBeNull();
    await expect(addFormula(other, id, "x")).rejects.toThrow("notFound");

    await saveProfile(salon, id, { ...about, photoConsent: false });
    expect(await photo(salon, photoId)).toBeNull();

    await eraseCustomer(salon, id);
    expect(await customerProfile(salon, id)).toBeNull();
    expect(await db.forContext(salon.ctx, (tx) => tx.colourFormula.count())).toBe(0);
  });
});
