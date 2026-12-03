// Promotes an existing user to admin, without exposing that through the API.
//
//   node scripts/make-admin.js someone@example.com
require("dotenv").config();

const sequelize = require("../config/db");
const User = require("../models/user");

(async () => {
  const email = process.argv[2];

  if (!email) {
    console.error("Usage: node scripts/make-admin.js <email>");
    process.exit(1);
  }

  const user = await User.findOne({ where: { email } });

  if (!user) {
    console.error(`No user found with email ${email}`);
    await sequelize.close();
    process.exit(1);
  }

  user.role = "admin";
  await user.save();

  console.log(`${email} is now an admin`);
  await sequelize.close();
})().catch(async (error) => {
  console.error("ERR", error.message);
  await sequelize.close();
  process.exit(1);
});
