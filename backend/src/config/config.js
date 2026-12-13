require("dotenv").config();


if (!process.env.MONGO_URL) {
  throw console.error("mongodb connection url is not define");
} else if (!process.env.JWT_SECRET) {
  throw console.error("jwt secret key is not defined");
} else if (!process.env.GEMINI_API_KEY) {
  throw console.log("Gemini api key is not found");
}

const config = {
    MONGO_URL:process.env.MONGO_URL,
    JWT_SECRET:process.env.JWT_SECRET,
    GEMINI_API_KEY :process.env.GEMINI_API_KEY

}

module.exports = config