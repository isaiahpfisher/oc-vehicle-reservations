export default (sequelize, Sequelize) => {
  const RequestEmailRecipient = sequelize.define(
    "requestEmailRecipient",
    {
      requestEmailId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
    },
    {
      indexes: [{ unique: true, fields: ["request_email_id", "user_id"] }],
    },
  );

  return RequestEmailRecipient;
};
