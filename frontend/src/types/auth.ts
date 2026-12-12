export interface Me {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  permissions: string[];
  must_change_password: boolean;
}
