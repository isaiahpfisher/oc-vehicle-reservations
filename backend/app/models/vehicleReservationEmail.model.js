export default (sequelize, Sequelize) => {
  const VehicleReservationEmail = sequelize.define("vehicleReservationEmail", {
    vehicleId: {
      type: Sequelize.INTEGER,
      allowNull: false,
      unique: true,
    },
    pickupInstructions: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    parkingSpace: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    keyPickup: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    returnInstructions: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    gasInstructions: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    cleaningInstructions: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    keyReturn: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
    pointOfContact: {
      type: Sequelize.TEXT,
      allowNull: true,
    },
  });

  return VehicleReservationEmail;
};
