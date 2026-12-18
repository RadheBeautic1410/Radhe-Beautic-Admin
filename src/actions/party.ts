"use server";

import { db } from "@/src/lib/db";
import { currentRole, currentUser } from "@/src/lib/auth";

import { UserRole } from "@prisma/client";
import { getPartybyId, getPartybyName } from "../data/party";
import { permissionError } from "@/src/lib/permissions/server";
import { PRODUCT_READ_PERMISSIONS } from "@/src/lib/permissions/registry";
import { buildLabelTag, isValidSupplierCode } from "@/src/lib/labelTag";

interface partyAddtionProps {
    name: string
}

export const partyAddition = async (
    data: partyAddtionProps
) => {
    const denied = await permissionError("upload.create");
    if (denied) return { error: denied.error };
    const user = await currentUser();
    const role = await currentRole();

    const { name } = data;

    if(name.length === 0) {
        return { error: "Party Name Can't be empty" }
    }
    const lowercaseName = name.toLowerCase();

    const dbparty = await getPartybyName(lowercaseName);

    if (dbparty) {
        return { error: "party Already Exist" }
    }

    await db.party.create({
        data: {
            normalizedLowerCase: lowercaseName,
            name,
        },
    });


    const dbpartyFetch = await getPartybyName(lowercaseName);
    return { success: "party Added!", data: dbpartyFetch }
}


export const partyDelete = async (
    id: string
) => {
    const denied = await permissionError("upload.create");
    if (denied) return { error: denied.error };
    const user = await currentUser();

    const role = await currentRole();

    const dbparty = await getPartybyId(id);


    if (!dbparty) {
        return { error: "party does not exist" }
    }

    const deletedparty = await db.party.delete({
        where: { id: id },
    });

    return { success: "Deletion Success!", deletedparty }
}

/** Every supplier with its label code and how many live designs it supplies. */
export async function getPartiesForManage() {
    const denied = await permissionError("parties.view");
    if (denied) return [];
    try {
        const [parties, usage] = await Promise.all([
            db.party.findMany({
                select: { id: true, name: true, normalizedLowerCase: true, code: true },
                orderBy: { name: "asc" },
            }),
            db.kurti.groupBy({
                by: ["party"],
                where: { isDeleted: false },
                _count: { _all: true },
            }),
        ]);
        // Kurti.party holds the party name as typed, so match case-insensitively.
        const counts = new Map<string, number>();
        for (const row of usage) {
            const key = (row.party ?? "").trim().toLowerCase();
            counts.set(key, (counts.get(key) ?? 0) + row._count._all);
        }
        return parties.map((p) => ({
            id: p.id,
            name: p.name,
            code: p.code ?? null,
            designCount: counts.get(p.normalizedLowerCase.trim()) ?? 0,
        }));
    } catch (error) {
        console.error("Failed to get parties:", error);
        return [];
    }
}

/** Adds a supplier from the Suppliers page, optionally with its 4-digit label code. */
export async function createParty(rawName: string, rawCode: string) {
    const denied = await permissionError("parties.edit");
    if (denied) return { success: false as const, error: denied.error };
    const name = String(rawName ?? "").trim().replace(/\s+/g, " ");
    const code = String(rawCode ?? "").trim();
    if (!name) return { success: false as const, error: "Enter the supplier name." };
    if (code && !isValidSupplierCode(code)) {
        return { success: false as const, error: "The code must be exactly 4 digits." };
    }
    try {
        const existing = await db.party.findFirst({
            where: { name: { equals: name, mode: "insensitive" } },
            select: { name: true },
        });
        if (existing || (await getPartybyName(name.toLowerCase()))) {
            return { success: false as const, error: `Supplier ${existing?.name ?? name} already exists.` };
        }
        if (code) {
            const clash = await db.party.findFirst({ where: { code }, select: { name: true } });
            if (clash) {
                return { success: false as const, error: `Code ${code} is already used by ${clash.name}.` };
            }
        }
        await db.party.create({
            data: { name, normalizedLowerCase: name.toLowerCase(), ...(code ? { code } : {}) },
        });
        return { success: true as const, name };
    } catch (error) {
        console.error("Failed to add party:", error);
        return { success: false as const, error: "Failed to add the supplier." };
    }
}

/** Sets (or, with an empty value, clears) a supplier's 4-digit label code. */
export async function setPartyCode(id: string, rawCode: string) {
    const denied = await permissionError("parties.edit");
    if (denied) return { success: false as const, error: denied.error };
    const code = String(rawCode ?? "").trim();
    if (code && !isValidSupplierCode(code)) {
        return { success: false as const, error: "The code must be exactly 4 digits." };
    }
    try {
        if (code) {
            const clash = await db.party.findFirst({
                where: { code, id: { not: id } },
                select: { name: true },
            });
            if (clash) {
                return { success: false as const, error: `Code ${code} is already used by ${clash.name}.` };
            }
        }
        await db.party.update({ where: { id }, data: { code: code || null } });
        return { success: true as const };
    } catch (error) {
        console.error("Failed to save party code:", error);
        return { success: false as const, error: "Failed to save the code." };
    }
}

/**
 * The supplier + price tag to print on a kurti's barcode labels, or null when its
 * supplier has no code or it has no purchase price.
 */
export async function getKurtiLabelTag(kurtiCode: string): Promise<string | null> {
    const denied = await permissionError(PRODUCT_READ_PERMISSIONS);
    if (denied) return null;
    try {
        const kurti = await db.kurti.findUnique({
            where: { code: kurtiCode.toUpperCase() },
            select: { party: true, actualPrice: true },
        });
        if (!kurti?.party) return null;
        const party = await db.party.findUnique({
            where: { normalizedLowerCase: kurti.party.trim().toLowerCase() },
            select: { code: true },
        });
        return buildLabelTag(party?.code, kurti.actualPrice);
    } catch (error) {
        console.error("Failed to build label tag:", error);
        return null;
    }
}