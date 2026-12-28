import { createHash, generateKeyPairSync, sign, verify } from "node:crypto";
import { Address, Keypair, Networks, Operation, hash, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { fromHex, toHex } from "@/lib/bytes";
import {
  accountAddress, credentialIdOf, isKeyData, keyDataFrom, MAX_POT, rawSignature, struct, u32, verificationCode,
} from "@/lib/encoding";

const point = new Uint8Array(65).fill(7);
point[0] = 4;
const id = new Uint8Array(16).fill(9);

describe("key data", () => {
  it("keeps the public key and credential id apart", () => {
    const keyData = keyDataFrom(point, id);
    expect(keyData).toHaveLength(81);
    expect(credentialIdOf(keyData)).toEqual(id);
    expect(isKeyData(toHex(keyData))).toBe(true);
  });

  it.each(["", "04", `05${"00".repeat(80)}`, `04${"0".repeat(159)}`, `04${"zz".repeat(80)}`])(
    "refuses malformed key data %#", (hex) => expect(isKeyData(hex)).toBe(false));

  it("refuses a compressed public key", () =>
    expect(() => keyDataFrom(new Uint8Array(33).fill(2), id)).toThrow());
});

describe("rawSignature", () => {
  const order = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  it("always gives a valid low-S signature", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    for (let i = 0; i < 200; i++) {
      const message = Buffer.from(`message ${i}`);
      const raw = rawSignature(sign("sha256", message, privateKey));
      expect(raw).toHaveLength(64);
      expect(BigInt(`0x${toHex(raw.slice(32))}`) <= order / 2n).toBe(true);
      expect(verify("sha256", message, { key: publicKey, dsaEncoding: "ieee-p1363" }, raw)).toBe(true);
    }
  });
  it("refuses something that isn't a signature", () =>
    expect(() => rawSignature(new Uint8Array([1, 2, 3]))).toThrow());
});

describe("accountAddress", () => {
  const deployer = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey();
  it("matches the address the network derives for the same deployer and salt", () => {
    const salt = createHash("sha256").update(id).digest();
    const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
      networkId: hash(new TextEncoder().encode(Networks.TESTNET)),
      contractIdPreimage: (() => {
        const op = Operation.createCustomContract({
          address: new Address(deployer), wasmHash: new Uint8Array(32), salt, constructorArgs: [],
        });
        if (op.body.type !== "invokeHostFunction") throw new Error("unexpected");
        const fn = op.body.invokeHostFunctionOp.hostFunction;
        if (fn.type !== "hostFunctionTypeCreateContractV2") throw new Error("unexpected");
        return fn.createContractV2.contractIdPreimage;
      })(),
    }));
    expect(accountAddress(id, deployer)).toBe(Address.contract(hash(preimage.toXdr())).toString());
  });
  it("differs for a different passkey", () =>
    expect(accountAddress(id, deployer)).not.toBe(accountAddress(new Uint8Array(16), deployer)));
  it("gives each pot its own account and leaves the main one where it was", () => {
    const pots = Array.from({ length: MAX_POT + 1 }, (_, pot) => accountAddress(id, deployer, pot));
    expect(new Set(pots).size).toBe(MAX_POT + 1);
    expect(pots[0]).toBe(accountAddress(id, deployer));
  });
});

describe("verificationCode", () => {
  const code = verificationCode("token", "CA", "04aa");
  it("is six digits", () => expect(code).toMatch(/^\d{3} \d{3}$/));
  it.each([["other", "CA", "04aa"], ["token", "CB", "04aa"], ["token", "CA", "04ab"]])(
    "changes with the invite, the account and the key", (...args) =>
      expect(verificationCode(...(args as [string, string, string]))).not.toBe(code));
});

it("struct sorts its fields the way contracts expect", () => {
  const value = struct({ b: u32(1), a: u32(2) });
  if (value.type !== "scvMap") throw new Error("unexpected");
  expect(value.map?.map((entry) => String(entry.key.type === "scvSymbol" && entry.key.sym))).toEqual(["a", "b"]);
});

it("fromHex refuses anything but hex", () => {
  expect(() => fromHex("abc")).toThrow();
  expect(() => fromHex("zz")).toThrow();
});
