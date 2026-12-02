export default (sequelize, Sequelize) => {
  const VehicleType = sequelize.define("vehicleType", {
    name: {
      type: Sequelize.STRING,
      allowNull: false,
      unique: true,
    },
    identifier: {
      type: Sequelize.ENUM("VIN", "Serial"),
      allowNull: false,
    },
    // Feature 22: only boolean true is stored as true; the column name keeps the spec's capitals.
    requiresCDL: {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "requires_CDL",
    },
  });

  return VehicleType;
};
