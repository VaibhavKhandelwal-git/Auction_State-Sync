export interface SignupFormValues {
  fullName: string;
  username: string;
  email: string;
  password: string;
}

export interface SignupApiPayload {
  username: string;
  fullname: string;
  email: string;
  password: string;
}

export declare const toSignupPayload: (data: SignupFormValues) => SignupApiPayload;
