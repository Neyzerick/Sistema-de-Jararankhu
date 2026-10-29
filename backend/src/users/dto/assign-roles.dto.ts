import { IsArray, ArrayNotEmpty, IsNotEmpty, IsString } from 'class-validator';

export class AssignRolesDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'Debe asignar al menos un rol al usuario' })
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  roles: string[];
}
