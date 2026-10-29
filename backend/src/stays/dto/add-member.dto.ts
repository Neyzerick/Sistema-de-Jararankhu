import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AddMemberDto {
  @IsString()
  @IsOptional()
  @MaxLength(50, { message: 'El nombre no puede exceder 50 caracteres' })
  name?: string;
}
