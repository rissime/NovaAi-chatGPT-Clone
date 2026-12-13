const mongoose = require('mongoose');

async function connectDb(){
    await mongoose.connect(process.env.MONGO_URL)
    .then(()=>{
         console.log("connect tO DB successfully")
    })
    .catch(err=>{
        console.log("Error is found in ENV")
    })
}

module.exports = connectDb