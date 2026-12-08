export const EMAIL_KINDS = ["status", "reservation", "custom"];

export default (sequelize, Sequelize) => {
  const RequestEmail = sequelize.define("requestEmail", {
    vehicleRequestId: {
      type: Sequelize.INTEGER,
      allowNull: false,
    },
    vehicleId: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    // The assignment this reservation email was sent for. A new assignment can be sent again.
    assignmentId: {
      type: Sequelize.INTEGER,
      allowNull: true,
      unique: true,
    },
    kind: {
      type: Sequelize.ENUM(...EMAIL_KINDS),
      allowNull: false,
    },
    subject: {
      type: Sequelize.TEXT,
      allowNull: false,
    },
    body: {
      type: Sequelize.TEXT,
      allowNull: false,
    },
    senderUserId: {
      type: Sequelize.INTEGER,
      allowNull: true,
    },
    tracksRead: {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    readAt: {
      type: Sequelize.DATE,
      allowNull: true,
    },
    sentAt: {
      type: Sequelize.DATE,
      allowNull: false,
    },
  });

  return RequestEmail;
};
