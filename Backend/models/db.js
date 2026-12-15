const mongoose = require("mongoose");

const mongo_url = process.env.MONGO_URL;

const connectDB = async () => {
    if (!mongo_url) {
        console.error("Mongo Err: MONGO_URL is not defined in .env");
        return;
    }

    try {
        await mongoose.connect(mongo_url, {
            serverSelectionTimeoutMS: 5000,
        });
        console.log("MongoDB connected...");
    } catch (err) {
        console.error("Mongo Err", err.message || err);
        setTimeout(connectDB, 5000);
    }
};

connectDB();
