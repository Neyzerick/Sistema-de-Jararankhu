import { IsOptional, IsString } from 'class-validator';

export class AddMemberDto {
  @IsString()
  @IsOptional()
  name?: string;
}
