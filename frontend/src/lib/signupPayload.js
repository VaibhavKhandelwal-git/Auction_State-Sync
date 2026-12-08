export const toSignupPayload = ({ fullName, username, email, password }) => ({
  username,
  fullname: fullName,
  email,
  password,
});
