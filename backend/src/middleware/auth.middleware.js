const express = require("express");
const userModel = require("../models/user.model");
const jwt = require("jsonwebtoken");
async function authUser(req, res, next) {
  const { token } = req.cookies;

  if (!token) {
    return res.status(401).json({
      message: "User Is Unauthorizied",
    });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await userModel.findOne(decoded._id);
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      message: "User is Unauthorized",
    });
  }
}

module.exports = {
    authUser
}