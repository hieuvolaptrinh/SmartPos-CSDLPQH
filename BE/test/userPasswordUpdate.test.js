import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { User } from "../src/models/userModel.js";

test("updating a user stores a bcrypt hash of the new password", async (t) => {
  const id = new mongoose.Types.ObjectId();
  const password = "Abc123";
  const write = t.mock.method(User.collection, "findOneAndUpdate", async (filter, update) => {
    assert.equal(filter._id.toString(), id.toString());
    assert.equal(update.$set.name, "New Name");
    assert.notEqual(update.$set.password, password);
    assert.equal(await bcrypt.compare(password, update.$set.password), true);
    return { _id: id, name: update.$set.name };
  });

  const user = await User.updateUser(id, { password, name: "New Name" });

  assert.equal(user.name, "New Name");
  assert.equal(write.mock.callCount(), 1);
});

test("user updates still reject invalid passwords and other invalid fields", async (t) => {
  const id = new mongoose.Types.ObjectId();
  const write = t.mock.method(User.collection, "findOneAndUpdate", async () => null);

  await assert.rejects(
    User.updateUser(id, { password: "abcdef" }),
    /Password must contain at least one letter and one number/
  );
  await assert.rejects(
    User.updateUser(id, { password: "Abc123", status: "unknown" }),
    (error) => Boolean(error.errors?.status) && !error.errors.password
  );
  assert.equal(write.mock.callCount(), 0);
});

test("updating a user without a password leaves the stored password alone", async (t) => {
  const id = new mongoose.Types.ObjectId();
  const write = t.mock.method(User.collection, "findOneAndUpdate", async (_filter, update) => {
    assert.equal(Object.hasOwn(update.$set, "password"), false);
    return { _id: id, status: update.$set.status };
  });

  const user = await User.updateUser(id, { status: "inactive" });

  assert.equal(user.status, "inactive");
  assert.equal(write.mock.callCount(), 1);
});
